(function initCartelera() {
  if(!window.hexaLoadDate||!window.hexaSetFeed||!window.HEXA_ADAPTER)return;
  const now=()=>window.HEXA_ADAPTER.dayOf(Date.now());
  window.hexaLoadDate(now());
  window.setInterval(()=>{
    const current=window.HEXA_FEED;
    if(document.visibilityState!=='visible'||window.hexaLoadDate.pendingDate||current?.date!==now())return;
    if(current?.events?.some(e=>e.status==='live'&&!e.stale))window.hexaLoadDate(current.date);
  },60000);
})();
