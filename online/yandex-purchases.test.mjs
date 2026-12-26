import test from 'node:test';
import assert from 'node:assert/strict';
import { createYandexPurchases } from './yandex-purchases.js';
import { createRanchState, MAX_COINS, validateRanchSave, petIncomePerPeriod, petSalePrice } from '../ranch-state.js';
import { MAX_DISTANCE } from '../ranch-economy.js';
import { getPlatformPerkEntitlements, mountPlatformPerkStore, purchasePlatformPerk, subscribePlatformPerkStore } from '../platform-perks.js';

const products={income:'fixture-income-v1',range:'fixture-range-v1'};
const item=(id,price='29 YAN',icon='https://example.invalid/currency.png')=>({
  id,price,priceCurrencyCode:'YAN',getPriceCurrencyImage:size=>{assert.equal(size,'small');return icon;},
});
const sale=id=>({productID:id,purchaseToken:'synthetic-fixture-token'});
const gesture=Object.freeze({isTrusted:true});
const defer=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
function fixture(options={}) {
  const calls={payments:0,history:0,catalog:0,purchases:[],pause:[],consume:0};
  let history=[], offers=[item(products.income),item(products.range,'29 ₽')], online=true;
  const billing={
    getPurchases(){calls.history++;return Promise.resolve(history);},
    getCatalog(){calls.catalog++;return Promise.resolve(offers);},
    purchase(args){calls.purchases.push(args);return Promise.resolve(sale(args.id));},
    consumePurchase(){calls.consume++;throw new Error('Persistent purchase must not be consumed');},
  };
  const sdk={getPayments(...args){assert.equal(args.length,0);calls.payments++;return Promise.resolve(billing);}};
  const shop=createYandexPurchases({
    productIds:products,setCheckoutPaused:value=>calls.pause.push(value),isOnline:()=>online,
    isUserGesture:event=>event===gesture,timeoutMs:100,...options,
  });
  return {shop,sdk,billing,calls,setHistory:value=>{history=value;},setOffers:value=>{offers=value;},setOnline:value=>{online=value;}};
}

test('disabled config and missing SDK do not create ownership or invoke billing',async()=>{
  for(const productIds of [{},{income:'duplicate',range:'duplicate'}]){
    const f=fixture({productIds});f.setHistory([sale(products.income)]);
    assert.equal(await f.shop.initialize(f.sdk),false);
    assert.deepEqual(f.shop.getState().entitlements,{income:false,range:false});
    assert.equal(f.shop.getState().income.status,'unconfigured');
    assert.equal((await f.shop.purchase('income',gesture)).status,'unavailable');
    assert.equal(f.calls.payments,0);assert.equal(f.calls.purchases.length,0);
    f.shop.dispose();
  }
  const f=fixture();
  f.shop.markUnavailable();
  assert.equal(f.shop.getState().income.status,'unavailable');
  assert.equal(await f.shop.initialize(f.sdk),true);
  assert.equal(f.shop.getState().income.status,'ready');
  f.shop.dispose();
});

test('only enabled exact SKU and official localized price; account history deduplicates and never consumes',async()=>{
  const f=fixture();
  f.setOffers([item(products.income,'31 YAN','https://example.invalid/y.png'),item(products.range,'29 ₽','http://example.invalid/y.png'),item('unconfigured','700 YAN')]);
  f.setHistory([sale(products.income),sale(products.income),sale('unconfigured')]);
  await f.shop.initialize(f.sdk);
  const a=f.shop.getState();
  assert.deepEqual(a.income,{status:'active',price:'31 YAN',currencyIcon:'https://example.invalid/y.png'});
  assert.deepEqual(a.range,{status:'ready',price:'29 ₽',currencyIcon:null});
  assert.deepEqual(a.entitlements,{income:true,range:false});
  assert.equal((await f.shop.purchase('income',gesture)).status,'active');
  assert.equal((await f.shop.purchase('unconfigured',gesture)).status,'unavailable');
  assert.equal((await f.shop.purchase('range',{isTrusted:false})).status,'unavailable');
  assert.equal(f.calls.purchases.length,0);
  assert.equal(f.calls.consume,0);
  f.setHistory([]); // The next official, complete account history can differ.
  await f.shop.refresh();
  assert.deepEqual(f.shop.getState().entitlements,{income:false,range:false});
  f.shop.dispose();
});

test('trusted checkout is single in-flight and native success without history cannot activate or buy again',async()=>{
  const f=fixture(), native=defer();
  f.billing.purchase=args=>{f.calls.purchases.push(args);return native.promise;};
  await f.shop.initialize(f.sdk);
  const first=f.shop.purchase('income',gesture);
  assert.deepEqual(f.calls.pause,[true]);
  assert.equal(f.shop.getState().busy,'income');
  assert.equal((await f.shop.purchase('range',gesture)).status,'busy');
  assert.deepEqual(f.calls.purchases,[{id:products.income}]);
  const officialHistory=f.billing.getPurchases;
  f.billing.getPurchases=()=>Promise.reject(new Error('Temporary SDK history error'));
  native.resolve(sale(products.income));
  assert.equal((await first).status,'confirming');
  f.billing.getPurchases=officialHistory;
  assert.deepEqual(f.calls.pause,[true,false]);
  assert.equal(f.shop.getState().income.status,'unavailable');
  assert.equal(f.shop.getState().entitlements.income,false);
  assert.equal((await f.shop.purchase('income',gesture)).status,'confirming');
  assert.equal((await f.shop.purchase('range',gesture)).status,'confirming');
  for(let i=0;i<2;i++){
    assert.equal(await f.shop.refresh(),true);
    assert.equal(f.shop.getState().noteCode,'confirming');
    assert.equal(f.shop.getState().income.status,'unavailable');
    assert.equal(f.shop.getState().range.status,'unavailable');
    assert.equal(f.shop.getState().entitlements.income,false);
    assert.equal((await f.shop.purchase('income',gesture)).status,'confirming');
  }
  f.setHistory([sale(products.income),sale(products.income)]);
  await f.shop.refresh();
  assert.equal(f.shop.getState().noteCode,'confirmed');
  assert.deepEqual(f.shop.getState().entitlements,{income:true,range:false});
  assert.equal(f.calls.purchases.length,1);
  assert.equal(f.calls.consume,0);
  f.shop.dispose();
});

test('rejected/cancelled checkout never grants and releases pause; offline or unverified history blocks billing',async()=>{
  const f=fixture();
  f.billing.purchase=args=>{f.calls.purchases.push(args);return Promise.reject(new Error('SDK rejected'));};
  await f.shop.initialize(f.sdk);
  assert.equal((await f.shop.purchase('range',gesture)).status,'cancelled-or-failed');
  assert.deepEqual(f.calls.pause,[true,false]);
  assert.equal(f.shop.getState().entitlements.range,false);
  f.setOnline(false);
  assert.equal((await f.shop.purchase('range',gesture)).status,'offline');
  assert.equal(f.calls.purchases.length,1);
  f.setOnline(true);
  f.setHistory([{productID:products.range}]); // Incomplete data, no authoritative ownership.
  assert.equal(await f.shop.refresh(),false);
  assert.equal((await f.shop.purchase('range',gesture)).status,'unavailable');
  assert.equal(f.shop.getState().entitlements.range,false);
  f.shop.dispose();
});

test('rejected checkout with unavailable history recovers on a fresh SDK check without another charge',async()=> {
  for(const owned of [false,true]){
    const f=fixture();
    f.billing.purchase=args=>{f.calls.purchases.push(args);return Promise.reject(new Error('SDK rejected'));};
    await f.shop.initialize(f.sdk);
    const officialHistory=f.billing.getPurchases;
    f.billing.getPurchases=()=>Promise.reject(new Error('Temporary SDK history error'));
    assert.equal((await f.shop.purchase('range',gesture)).status,'confirming');
    assert.deepEqual(f.calls.pause,[true,false]);
    assert.deepEqual(f.shop.getState().entitlements,{income:false,range:false});
    assert.equal((await f.shop.purchase('range',gesture)).status,'confirming');
    assert.equal((await f.shop.purchase('income',gesture)).status,'confirming');
    assert.equal(await f.shop.refresh(),false);
    assert.equal(f.shop.getState().noteCode,'confirming');
    f.billing.getPurchases=officialHistory;
    f.setHistory(owned?[sale(products.range)]:[]);
    assert.equal(await f.shop.refresh(),true);
    const state=f.shop.getState();
    assert.equal(state.noteCode,owned?'confirmed':'cancelled-or-failed');
    assert.equal(state.range.status,owned?'active':'ready');
    assert.equal(state.income.status,'ready');
    assert.equal(state.entitlements.range,owned);
    assert.equal(f.calls.purchases.length,1);
    assert.equal(f.calls.consume,0);
    f.shop.dispose();
  }
});

test('a late history from replaced SDK cannot grant; catalog failure does not authorize an offer',async()=>{
  const f=fixture(), oldHistory=defer(), entered=defer();
  f.billing.getPurchases=()=>{entered.resolve();return oldHistory.promise;};
  const previous=f.shop.initialize(f.sdk);
  await entered.promise;
  const replacement={getPayments:async()=>({
    getPurchases:async()=>[],
    getCatalog:async()=>{throw new Error('No offers');},
    purchase:async()=>{throw new Error('must not launch');},
  })};
  assert.equal(await f.shop.initialize(replacement),true);
  oldHistory.resolve([sale(products.income)]);
  assert.equal(await previous,false);
  assert.equal(f.shop.getState().entitlements.income,false);
  assert.equal(f.shop.getState().income.status,'unavailable');
  f.shop.dispose();
});

test('valid official history restores an already-owned pass with no current catalog',async()=>{
  const f=fixture();
  f.billing.getCatalog=()=>Promise.reject(new Error('Catalog unavailable'));
  f.setHistory([sale(products.income)]);
  assert.equal(await f.shop.initialize(f.sdk),true);
  assert.deepEqual(f.shop.getState().income,{status:'active',price:null,currencyIcon:null});
  assert.equal(f.shop.getState().range.status,'unavailable');
  assert.equal((await f.shop.purchase('range',gesture)).status,'unavailable');
  assert.equal(f.calls.purchases.length,0);
  f.shop.dispose();
});

test('neutral shop has no ownership or payment handler before configured adapter and after unmount',async()=>{
  const f=fixture();
  assert.deepEqual(getPlatformPerkEntitlements(),{income:false,range:false});
  assert.equal((await purchasePlatformPerk('range',gesture)).status,'unavailable');
  const seen=[];
  const unsubscribe=subscribePlatformPerkStore(state=>{if(state.entitlements.range)seen.push(state.entitlements.range);});
  const detach=mountPlatformPerkStore(f.shop);
  try{
    f.setHistory([sale(products.range)]);
    await f.shop.initialize(f.sdk);
    assert.deepEqual(getPlatformPerkEntitlements(),{income:false,range:true});
    assert.ok(seen.length>=1);
  }finally{detach();unsubscribe();f.shop.dispose();}
  assert.deepEqual(getPlatformPerkEntitlements(),{income:false,range:false});
  assert.equal((await purchasePlatformPerk('range',gesture)).status,'unavailable');
});

test('entitlements affect future independent rates, never existing wallet/fraction, sales or save rights',()=>{
  let perk={income:false,range:false};
  const ranch=createRanchState({getEntitlements:()=>perk});
  const pet=ranch.catchPet('common');ranch.tryPlaceHeld();
  assert.equal(petIncomePerPeriod(pet),5);
  assert.equal(ranch.advanceProduction(110),0);
  const snapshotBefore=ranch.serializeSave();
  perk={income:true,range:true};
  assert.equal(ranch.serializeSave(),snapshotBefore);
  assert.equal(ranch.getSnapshot().economy.coinsPerPeriod,10);
  assert.equal(ranch.advanceProduction(45),1);
  assert.equal(JSON.parse(ranch.serializeSave()).economy.productionRemainder,0);
  assert.equal(ranch.trainShooting(1).distanceGain,2);
  assert.equal(petSalePrice(pet),60);
  const raw=ranch.serializeSave(), plain=createRanchState();
  assert.equal(plain.restoreSave(raw).status,'restored');
  assert.equal(plain.getSnapshot().economy.balance,1);
  assert.equal(plain.getSnapshot().progression.distance,2);
  assert.equal(plain.getSnapshot().economy.coinsPerPeriod,5);
  assert.equal(plain.trainShooting(1).distanceGain,1);
  assert.equal(plain.sellPet(pet.id).amount,60);
  const fake=JSON.parse(raw);
  fake.entitlements=perk;
  assert.equal(validateRanchSave(JSON.stringify(fake)).status,'invalid');
});

test('both doubled rates still clamp to existing monetary and distance limits without overflow',()=>{
  const ranch=createRanchState({getEntitlements:()=>({income:true,range:true})});
  ranch.catchPet('common');ranch.tryPlaceHeld();
  const data=JSON.parse(ranch.serializeSave());
  data.economy.balance=MAX_COINS-1;
  data.progression.distance=MAX_DISTANCE-1;
  assert.equal(ranch.restoreSave(JSON.stringify(data)).status,'restored');
  assert.equal(ranch.advanceProduction(Number.MAX_SAFE_INTEGER),1);
  assert.equal(ranch.getSnapshot().economy.balance,MAX_COINS);
  assert.equal(ranch.getSnapshot().economy.pendingCoins,0);
  assert.equal(ranch.trainShooting(Number.MAX_SAFE_INTEGER).distanceGain,1);
  assert.equal(ranch.advanceProduction(1000),0);
  assert.equal(ranch.trainShooting(1).distanceGain,0);
});
