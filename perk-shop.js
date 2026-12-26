import { isPlatformPaused, subscribePlatformPause } from './platform-pause.js';

const KEYS = ['income','range'];
const STATUS = new Set(['unconfigured','loading','ready','active','unavailable']);
const NAMES = {
  income:'×2 пассивного дохода',
  range:'×2 дальности за попадание',
};
const MESSAGES = {
  'cancelled-or-failed':'Покупка отменена или не завершилась.',
  confirming:'Проверяем покупку. Повторно платить не нужно.',
  confirmed:'Усиление применено.',
  unavailable:'Покупки пока недоступны.',
  offline:'Покупки пока недоступны.',
};

function priceText(item) {
  const price = item?.price;
  return typeof price === 'string' && price.length <= 120 && price.trim() ? price : '';
}
function safeIcon(value) {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function createPerkShop({ onPurchase, onRefresh } = {}) {
  const byId = id => document.getElementById(id);
  const root = byId('perkShop'), note = byId('perkStatus'), refresh = byId('perkRefresh');
  const controls = Object.fromEntries(KEYS.map(key=>{
    const prefix = 'perk' + (key === 'income' ? 'Income' : 'Range');
    const price = byId(prefix+'Price');
    return [key,{
      button:byId(prefix), caption:byId(prefix+'Caption'), price,
      priceLine:price?.parentElement, icon:byId(prefix+'Currency'), iconUrl:null, badIcon:null,
    }];
  }));
  if (!root || !note || !refresh || KEYS.some(key=>{
    const {button,caption,price,priceLine,icon}=controls[key];
    return !button||!caption||!price||!priceLine||!icon;
  })) return Object.freeze({render(){},dispose(){}});

  let model = null, localPending = null, checking = false, localError = '', disposed = false;
  const handlers = {};
  const accessible = () => !root.hidden && !root.closest('#ranchHud')?.hidden && !document.hidden &&
    document.hasFocus() && !isPlatformPaused();
  const canPurchase = (key,status,price) => status === 'ready' && Boolean(price) && !localPending && !checking &&
    !model?.busy && model?.noteCode !== 'confirming' && !isPlatformPaused() && typeof onPurchase === 'function';
  const canRefresh = () => model?.noteCode === 'confirming' && !localPending && !model?.busy && !checking &&
    !isPlatformPaused() && typeof onRefresh === 'function';
  function text(node,value) { if (node.textContent !== value) node.textContent = value; }
  function drawIcon(control,value) {
    const iconUrl = safeIcon(value);
    if (control.iconUrl !== iconUrl) {
      control.iconUrl = iconUrl;
      if (iconUrl && control.badIcon !== iconUrl) control.icon.src = iconUrl;
      else control.icon.removeAttribute('src');
    }
    control.icon.hidden = !iconUrl || control.badIcon === iconUrl;
  }
  function paint() {
    if (disposed) return;
    root.hidden = !model;
    if (!model) return;
    const busy = localPending || model.busy;
    root.dataset.busy = busy || (checking ? 'refresh' : '');
    let anyOffer = false, anyActive = false, anyLoading = false;
    for (const key of KEYS) {
      const row = model[key], control = controls[key];
      const rawStatus = STATUS.has(row?.status) ? row.status : 'unconfigured';
      const price = rawStatus === 'ready' ? priceText(row) : '';
      const status = rawStatus === 'ready' && !price ? 'unavailable' : rawStatus;
      anyOffer ||= status === 'ready';
      anyActive ||= status === 'active';
      anyLoading ||= status === 'loading';
      const available = canPurchase(key,status,price);
      control.button.dataset.state = status;
      control.button.setAttribute('aria-disabled',String(!available));
      control.button.setAttribute('aria-busy',String(busy===key));
      const caption = status === 'active' ? 'Активно навсегда' : busy === key ? 'Обработка…' :
        status === 'ready' ? 'Навсегда' : status === 'loading' ? 'Проверяем…' : 'Недоступно';
      text(control.caption,caption);
      control.priceLine.hidden = !price;
      text(control.price,price);
      drawIcon(control,price ? row.currencyIcon : null);
      const name = status === 'ready'
        ? 'Купить: ' + NAMES[key] + ', навсегда, ' + price
        : NAMES[key] + ', ' + caption;
      control.button.setAttribute('aria-label',name);
    }
    const message = localError || MESSAGES[model.noteCode] || (checking ? 'Проверяем покупку…' :
      busy ? 'Открываем покупку…' : anyLoading ? 'Проверяем доступность покупок…' :
      !anyOffer && !anyActive ? 'Покупки пока недоступны.' : '');
    text(note,message);
    refresh.hidden = model.noteCode !== 'confirming' || typeof onRefresh !== 'function';
    refresh.setAttribute('aria-disabled',String(!canRefresh()));
    text(refresh,checking ? 'Проверяем…' : 'Проверить покупку');
  }

  for (const key of KEYS) {
    const control = controls[key];
    handlers[key] = async event=>{
      if (!event.isTrusted || !accessible() || !canPurchase(key,model?.[key]?.status,priceText(model?.[key]))) return;
      localError = ''; localPending = key; paint();
      try { await onPurchase(key,event); }
      catch { localError = 'Не удалось открыть покупку.'; }
      finally { localPending = null; paint(); }
    };
    handlers[key+'Icon'] = ()=>{
      control.badIcon = control.iconUrl;
      control.icon.hidden = true;
    };
    control.button.addEventListener('click',handlers[key]);
    control.icon.addEventListener('error',handlers[key+'Icon']);
  }
  async function check(event) {
    if (!event.isTrusted || !accessible() || !canRefresh()) return;
    localError = ''; checking = true; paint();
    try { await onRefresh(event); }
    catch { localError = 'Не удалось проверить покупку.'; }
    finally { checking = false; paint(); }
  }
  refresh.addEventListener('click',check);
  const unsubscribe = subscribePlatformPause(paint);
  return Object.freeze({
    render(value) {
      if (disposed) return;
      model = value ?? null; localError = ''; paint();
    },
    dispose() {
      if (disposed) return;
      disposed = true; root.hidden = true; unsubscribe();
      refresh.removeEventListener('click',check);
      for (const key of KEYS) {
        controls[key].button.removeEventListener('click',handlers[key]);
        controls[key].icon.removeEventListener('error',handlers[key+'Icon']);
        controls[key].icon.removeAttribute('src');
      }
    },
  });
}
