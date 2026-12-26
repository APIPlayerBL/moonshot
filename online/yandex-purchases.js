// Only configured Yandex review builds import this adapter. Ownership comes
// from this SDK instance's official non-consumable purchase history.
export const PERK_KEYS = Object.freeze(['income','range']);
const SKU = /^[A-Za-z0-9._-]{1,96}$/;
const CONTROLS = /[\u0000-\u001f\u007f]/;
const MAX_PRODUCTS = 500, MAX_HISTORY = 5000;
const readResult = status => ({status});
const nonempty = (value,max) => typeof value === 'string' && value.length > 0 && value.length <= max;

function normalizeIds(raw) {
  const valid = key => typeof raw?.[key] === 'string' && SKU.test(raw[key]) ? raw[key] : null;
  const income = valid('income'), range = valid('range');
  return income && income === range ? {income:null,range:null} : {income,range};
}
function priceText(value) {
  return nonempty(value,80) && !CONTROLS.test(value) && value.trim() ? value : null;
}
function currencyIcon(product) {
  try {
    const raw = product.getPriceCurrencyImage?.('small');
    if (!nonempty(raw,2000) || CONTROLS.test(raw)) return null;
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
function catalogFor(value,ids) {
  if (!Array.isArray(value) || value.length > MAX_PRODUCTS) return null;
  const out = {};
  for (const key of PERK_KEYS) {
    if (!ids[key]) continue;
    const found = value.filter(product => product?.id === ids[key]);
    if (found.length !== 1) continue;
    const product = found[0];
    const price = priceText(product.price);
    if (!price) continue;
    out[key] = {price,currencyIcon:currencyIcon(product)};
  }
  return out;
}
function historyFor(value,ids) {
  if (!Array.isArray(value) || value.length > MAX_HISTORY) return null;
  const out = {income:false,range:false};
  for (const purchase of value) {
    if (!purchase || typeof purchase.productID !== 'string') return null;
    for (const key of PERK_KEYS) {
      if (!ids[key] || purchase.productID !== ids[key]) continue;
      if (!nonempty(purchase.purchaseToken,2048)) return null;
      out[key] = true;
    }
  }
  return out;
}
const defaultOnline = () => globalThis.navigator?.onLine !== false;
const defaultGesture = event => event?.isTrusted === true && globalThis.navigator?.userActivation?.isActive !== false;

export function createYandexPurchases({
  productIds, setCheckoutPaused=()=>{}, canCheckout=()=>true, isOnline=defaultOnline,
  isUserGesture=defaultGesture, timeoutMs=6000,
} = {}) {
  const ids = normalizeIds(productIds);
  const configured = PERK_KEYS.some(key=>ids[key]);
  const listeners = new Set();
  let activeSdk=null, payments=null, epoch=0, disposed=false, waiting=configured, checking=null;
  let catalog={}, entitlement=Object.freeze({income:false,range:false}), historyVerified=false;
  let busy=null, pending=null, noteCode=null, hold=false, snapshot;
  const wait = Number.isFinite(timeoutMs) ? Math.min(20_000,Math.max(1,timeoutMs)) : 6000;

  function stateFor(key) {
    const purchased=entitlement[key], offer=catalog[key];
    const status=!ids[key] ? 'unconfigured' : purchased ? 'active'
      : (waiting || checking) ? 'loading'
        : payments && historyVerified && offer && pending===null && isOnline() ? 'ready' : 'unavailable';
    return Object.freeze({status,price:offer?.price??null,currencyIcon:offer?.currencyIcon??null});
  }
  function publish() {
    snapshot=Object.freeze({
      income:stateFor('income'),range:stateFor('range'),busy,noteCode,entitlements:entitlement,
    });
    for (const listener of [...listeners]) {
      try { listener(snapshot); } catch { /* Optional observers cannot affect billing. */ }
    }
  }
  function bounded(operation) {
    let timer;
    const limited=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('SDK unavailable')),wait);});
    const call=Promise.resolve().then(operation);
    return Promise.race([call,limited]).finally(()=>clearTimeout(timer));
  }
  function current(ticket) { return !disposed&&epoch===ticket; }
  function setHold(value) {
    if(hold===value)return;
    hold=value;
    setCheckoutPaused(value);
  }
  function subscribe(listener) {
    if(typeof listener!=='function')throw new TypeError('Expected perk listener');
    listeners.add(listener);
    return ()=>listeners.delete(listener);
  }
  function markUnavailable() {
    if(!configured||disposed||busy!==null)return;
    waiting=false;
    historyVerified=false;
    noteCode='unavailable';
    publish();
  }
  function initialize(sdk) {
    if(!configured||disposed)return Promise.resolve(false);
    if(!sdk||typeof sdk.getPayments!=='function') { markUnavailable();return Promise.resolve(false); }
    if(busy!==null)return Promise.resolve(false);
    if(activeSdk!==sdk){
      epoch++;
      activeSdk=sdk;payments=null;checking=null;catalog={};pending=null;
      entitlement=Object.freeze({income:false,range:false});
      historyVerified=false;noteCode=null;waiting=true;
      publish();
    }
    return refresh();
  }
  function refresh(whilePurchasing=false) {
    if(!configured||disposed||!activeSdk||(!whilePurchasing&&busy!==null))return Promise.resolve(false);
    if(checking)return checking;
    if(!isOnline()){
      waiting=false;historyVerified=false;noteCode=pending?'confirming':'offline';publish();
      return Promise.resolve(false);
    }
    const sdk=activeSdk,ticket=epoch;
    const operation=(async()=>{
      try{
        if(!payments){
          const api=await bounded(()=>sdk.getPayments());
          if(!current(ticket))return false;
          if(typeof api?.getPurchases!=='function'||typeof api?.getCatalog!=='function'||typeof api?.purchase!=='function')throw new Error('SDK unavailable');
          payments=api;
        }
        const api=payments;
        const [catalogResult,historyResult]=await Promise.allSettled([
          bounded(()=>api.getCatalog()),bounded(()=>api.getPurchases()),
        ]);
        if(!current(ticket))return false;
        catalog=catalogResult.status==='fulfilled' ? catalogFor(catalogResult.value,ids)??{} : {};
        const found=historyResult.status==='fulfilled' ? historyFor(historyResult.value,ids) : null;
        historyVerified=found!==null;
        if(found){
          entitlement=Object.freeze(found);
          if(pending&&found[pending.key]){pending=null;noteCode='confirmed';}
          else if(pending&&!pending.sticky){pending=null;noteCode='cancelled-or-failed';}
          else if(pending)noteCode='confirming';
          else if(noteCode==='offline'||noteCode==='unavailable')noteCode=null;
        }else noteCode=pending?'confirming':'unavailable';
        return historyVerified;
      }catch{
        if(current(ticket)){historyVerified=false;catalog={};noteCode=pending?'confirming':'unavailable';}
        return false;
      }finally{
        if(current(ticket)){waiting=false;checking=null;publish();}
      }
    })();
    checking=operation;
    publish();
    return operation;
  }
  async function purchase(key,event) {
    if(!PERK_KEYS.includes(key)||disposed||!ids[key])return readResult('unavailable');
    if(busy!==null||checking)return readResult('busy');
    if(entitlement[key])return readResult('active');
    if(pending!==null)return readResult('confirming');
    if(!isOnline()){
      historyVerified=false;noteCode='offline';publish();return readResult('offline');
    }
    if(!payments||!historyVerified||!catalog[key]||!canCheckout()||!isUserGesture(event))return readResult('unavailable');

    const api=payments,ticket=epoch;
    busy=key;noteCode=null;publish();
    let returned=false;
    try{
      // Do not await before opening the native SDK sheet: retain trusted activation.
      setHold(true);
      await api.purchase({id:ids[key]});
      returned=true;
    }catch{ /* The SDK rejects both cancellation and payment/network errors. */ }
    finally{
      if(current(ticket)){
        try{setHold(false);}catch{ /* Preserve fail-closed billing state. */ }
      }
    }
    if(!current(ticket))return readResult('unavailable');
    // A fulfilled sheet must never be relaunched just because its receipt is late.
    // A rejected sheet with unavailable history can be retried after a fresh
    // authoritative history check confirms this account has no such purchase.
    if(returned)pending={key,sticky:true};
    const verified=await refresh(true);
    if(!current(ticket))return readResult('unavailable');
    if(!verified&&!entitlement[key]&&!pending)pending={key,sticky:false};
    const status=entitlement[key]?'confirmed':pending?.key===key?'confirming':'cancelled-or-failed';
    noteCode=status;
    busy=null;
    publish();
    return readResult(status);
  }
  function dispose() {
    if(disposed)return;
    disposed=true;epoch++;
    activeSdk=null;payments=null;checking=null;catalog={};busy=null;pending=null;waiting=false;historyVerified=false;noteCode=null;
    entitlement=Object.freeze({income:false,range:false});
    try{setHold(false);}catch{}
    publish();listeners.clear();
  }

  publish();
  return Object.freeze({getState:()=>snapshot,subscribe,initialize,refresh:()=>refresh(),purchase,markUnavailable,dispose});
}
