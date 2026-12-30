// Dashboard's existing text is updated from actual source receipts.
const el=document.getElementById('modeTag');
if(el){
 const update=()=>{const label=el.textContent.trim();el.dataset.state=label==='LIVE · Source-backed'?'retrieved':label==='LIVE · Partial retrieval'?'partial':label==='LIVE REQUEST · Loading'?'fetching':label==='LIVE · Unavailable'||label==='Unavailable'?'unavailable':'neutral';};
 new MutationObserver(update).observe(el,{childList:true,characterData:true,subtree:true});update();
}
