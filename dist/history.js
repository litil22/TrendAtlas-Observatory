// Browser-local coverage records only: no search terms, identifiers or personal data.
export const REFRESH_MS=300000;
export function recordCoverage(history,snapshot){
 const h=history&&typeof history==='object'&&!Array.isArray(history)?history:{};
 if(snapshot?.mode!=='live'||!snapshot.sources?.some(s=>s.id==='google'&&s.status!=='unavailable'&&s.retrievedAt)||!/^[A-Z]{2}$/.test(snapshot.country??'')||!Number.isFinite(Date.parse(snapshot.retrievedAt))||!Array.isArray(snapshot.rows))return h;
 const old=Array.isArray(h[snapshot.country])?h[snapshot.country]:[];
 if(old.some(r=>r.at===snapshot.retrievedAt))return h;
 const clean=old.filter(r=>r&&Number.isFinite(Date.parse(r.at))&&Number.isInteger(r.count)&&r.count>=0).map(r=>({at:r.at,count:r.count}));
 return {...h,[snapshot.country]:[...clean,{at:snapshot.retrievedAt,count:snapshot.rows.length}].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(-20)};
}
export function autoRefreshPlan({enabled,mode,visible,online=true,loading,now=Date.now()}){
 return enabled&&mode==='live'&&visible&&online&&!loading?now+REFRESH_MS:null;
}
