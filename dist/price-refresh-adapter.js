import {createRefreshController} from './refresh-controller.js';

// Exact v0.9 market-prices API, public selected pairs only. No arbitrary external
// URLs, model calls, broad research bundles, or static annual-production calls.
export function pricePolicy(catalog,selection){
  const {country,product,mode}=selection??{},market=Object.hasOwn(catalog?.marketPrices?.markets??{},country)?catalog.marketPrices.markets[country]:null;
  const supported=mode==='live'&&Boolean(market?.products?.includes(product));
  return {supported,key:supported?`${country}:${product}`:null,successMs:3_600_000,errorMs:300_000,maxBackoffMs:3_600_000,staleAfterMs:(market?.frequency==='Weekly'?14:62)*86_400_000};
}
export function makePriceFetcher({getCatalog,fetcher=fetch}={}){
  return async (selection,{signal})=>{
    if(!pricePolicy(getCatalog(),selection).supported)throw Error('Unsupported price selection');
    const {country,product}=selection;
    const response=await fetcher('./api/v1/market-prices?'+new URLSearchParams({country,product}),{signal,headers:{Accept:'application/json'}});
    if(!response.ok){const error=new Error('Price source HTTP '+response.status);error.status=response.status;error.retryAfter=response.headers.get('Retry-After');throw error;}
    const payload=await response.json();
    if(payload?.country!==country||payload?.product!==product)throw Error('Mismatched selected price response');
    return payload;
  };
}
export function createPriceRefresh({getCatalog,fetcher,onState,...clock}){
  return createRefreshController({fetchSelection:makePriceFetcher({getCatalog,fetcher}),policyFor:selection=>pricePolicy(getCatalog(),selection),onState,...clock});
}
