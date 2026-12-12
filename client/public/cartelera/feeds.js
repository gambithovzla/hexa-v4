(function(global) {
'use strict';
const espn='https://site.api.espn.com/apis/site/v2/sports/';
const mlb='https://statsapi.mlb.com/api/v1/schedule';
const configs=[
 ['epl','soccer','Premier League','soccer/eng.1'],
 ['laliga','soccer','LaLiga','soccer/esp.1'],
 ['por','soccer','Liga Portugal','soccer/por.1'],
 ['arg','soccer','Liga Profesional Argentina','soccer/arg.1'],
 ['nba','nba','NBA','basketball/nba'],
 ['nfl','nfl','NFL','football/nfl'],
 ['nhl-espn','nhl','NHL','hockey/nhl'],
];
const compact = { 'Manchester City':'Man. City', 'Newcastle United':'Newcastle', 'Leeds United':'Leeds', 'Racing Santander':'Racing Santander', 'Málaga':'Málaga', 'Aguilas del Zulia':'Águilas del Zulia', 'Caribes de Anzoategui':'Caribes de Anzoátegui' };
const supported = ['soccer','nfl','nba','nhl','mlb','lvbp'];
const fmt = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Lima'});
const dayOf = value => {
  const t = new Date(value);
  if (!Number.isFinite(t.getTime())) return '';
  const d = Object.fromEntries(fmt.formatToParts(t).map(p=>[p.type,p.value]));
  return d.year+'-'+d.month+'-'+d.day;
};
const setDate = (day,n) => {const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const num = x => x===''||x==null||!Number.isFinite(Number(x)) ? null : Number(x);
const american = x => {if(x==='EVEN') return 2;const n=num(x);return n===null||Math.abs(n)<100?null:Number((n>0?1+n/100:1+100/Math.abs(n)).toFixed(2));};
const fullname = t => t && (t.displayName || t.name) || '';
const state = x => ({ in:'live', post:'final', pre:'upcoming' })[x] || null;
const socStats = [['totalShots','Remates'],['shotsOnTarget','A puerta'],['possessionPct','Posesión %'],['wonCorners','Córners']];
const otherStats = [['fieldGoalPct','Tiros de campo %'],['rebounds','Rebotes'],['assists','Asistencias'],['shotsTotal','Remates'],['shots','Remates'],['passingYards','Yardas por aire'],['rushingYards','Yardas por tierra']];

function readPrice(quote, side, status) {
  const m=quote?.moneyline?.[side]; if(!m) return null;
  return american(status==='live'?m.current?.odds:m.close?.odds??m.open?.odds);
}
function oddsFor(c,status,sport) {
  if(status==='final') return null;
  const q=Array.isArray(c.odds)?c.odds.find(x=>x&&x.provider?.name):null;
  if(!q) return null;
  const odds=[readPrice(q,'home',status), sport==='soccer'?readPrice(q,'draw',status):null, readPrice(q,'away',status)];
  const markets=[];
  const component=(node)=>status==='live'?node?.current:node?.close??node?.open;
  const totalOver=component(q.total?.over), totalUnder=component(q.total?.under);
  const oLine=String(totalOver?.line??'').replace(/^[oO]/,'');
  const uLine=String(totalUnder?.line??'').replace(/^[uU]/,'');
  const over=american(totalOver?.odds),under=american(totalUnder?.odds);
  if(oLine===uLine&&num(oLine)!==null&&over&&under){
    markets.push({title:'Total · '+oLine,options:[{label:'Más de '+oLine,price:over},{label:'Menos de '+oLine,price:under}]});
  }
  const spreadHome=component(q.pointSpread?.home),spreadAway=component(q.pointSpread?.away);
  const hLine=num(spreadHome?.line),aLine=num(spreadAway?.line);
  const hPrice=american(spreadHome?.odds),aPrice=american(spreadAway?.odds);
  if(hLine!==null&&aLine!==null&&hLine===-aLine&&hPrice&&aPrice){
    markets.push({title:'Hándicap',options:[{label:'Local '+spreadHome.line,price:hPrice},{label:'Visitante '+spreadAway.line,price:aPrice}]});
  }
  const full=odds[0]&&odds[2]&&(sport!=='soccer'||odds[1]);
  if(!full&&!markets.length) return null;
  return {...(full?{odds}:{}), markets, book:q.provider.name+' vía ESPN'};
}
function eventFromEspn(e, config, observed, date) {
  const [key,sport,league] = config;
  const c=e.competitions?.[0], h=c?.competitors?.find(x=>x.homeAway==='home'), a=c?.competitors?.find(x=>x.homeAway==='away'), st=e.status||c?.status;
  const status=state(st?.type?.state), start=e.date||c?.date;
  if(!h||!a||!status||dayOf(start)!==date||/(postponed|canceled|abandoned|suspended|delayed)/i.test((st.type.name||'')+' '+(st.type.detail||''))) return null;
  const name=t=>compact[fullname(t.team)]||fullname(t.team);
  const score=status==='upcoming'?null:[num(h.score),num(a.score)];
  const stats=status==='upcoming'?[]:(sport==='soccer'?socStats:otherStats).flatMap(([slug,label])=>{
    const get=t=>num(t.statistics?.find(x=>x.name===slug)?.displayValue);
    const x=get(h),y=get(a); return x===null||y===null?[]:[[label,x,y]];
  });
  const offer=oddsFor(c,status,sport);
  const clock=status==='live'?(st.type.shortDetail||st.displayClock||''):null;
  const input={id:key+':'+String(e.id),sport,league,start,status,home:name(h),away:name(a),clock,source:'ESPN',observedAt:observed,stats};
  if(!input.home||!input.away) return null;
  if(score?.every(n=>n!==null)) input.score=score;
  if(offer) {Object.assign(input,offer); input.oddsAt=observed;}
  const notes=[];
  if(h.records?.[0]?.summary&&a.records?.[0]?.summary&&status==='upcoming')notes.push(input.home+' llega con registro '+h.records[0].summary+' y '+input.away+' con '+a.records[0].summary+'.');
  if(score?.every(n=>n!==null)) notes.push((status==='final'?'Marcador final: ':'Marcador en la última lectura: ')+score[0]+'–'+score[1]+'.');
  if(key==='arg'&&/Rosario/.test(input.home)&&/River/.test(input.away)&&date==='2026-12-12')notes.push('Final del Clausura. «Ganador en 90 min» no incluye prórroga ni penales; es distinto de «campeón».');
  if(stats.length&&sport==='soccer') {
    const shots=stats.find(x=>x[0]==='Remates'), sog=stats.find(x=>x[0]==='A puerta');
    if(shots)notes.push('Remates: '+shots[1]+'–'+shots[2]+(sog?' (a puerta: '+sog[1]+'–'+sog[2]+').':'.'));
  }
  if(offer)notes.push('La pestaña Cuotas muestra una referencia del proveedor. La hora corresponde a nuestra lectura, no a una confirmación de precio en tu cuenta.');
  input.analysis=notes.join(' ')||'No hay suficiente contexto verificado para analizar este partido en la vista previa.';
  return input;
}
function baseball(data,sport,observed,date) {
  const lvbpIds=new Set([692,693,694,695,696,697,698,699]);
  return (data.dates||[]).flatMap(d=>d.games||[]).flatMap(g=>{
    const h=g.teams?.home,a=g.teams?.away, stateName=g.status?.abstractGameState, status={Live:'live',Final:'final',Preview:'upcoming'}[stateName];
    if(!h||!a||!status||dayOf(g.gameDate)!==date||/postponed|canceled|suspended|delayed/i.test(g.status?.detailedState||'')) return [];
    // MLB's winter-league sport includes several countries. Keep both teams within the eight LVBP clubs.
    if(sport==='lvbp'&&(!lvbpIds.has(h.team.id)||!lvbpIds.has(a.team.id))) return [];
    const names=t=>compact[fullname(t.team)]||fullname(t.team);
    const record=t=>t.leagueRecord?.wins!=null&&t.leagueRecord?.losses!=null?t.leagueRecord.wins+'–'+t.leagueRecord.losses:null;
    const e={id:sport+':'+String(g.gamePk),sport,league:sport==='lvbp'?'LVBP':'MLB',start:g.gameDate,status,home:names(h),away:names(a),source:'MLB Stats API',observedAt:observed,stats:[]};
    if(status!=='upcoming'&&num(h.score)!==null&&num(a.score)!==null)e.score=[num(h.score),num(a.score)];
    if(status==='live'&&g.linescore?.currentInning)e.clock='Entrada '+g.linescore.currentInning;
    const sentences=[];
    if(e.score) sentences.push((status==='final'?'Marcador final: ':'Último marcador leído: ')+e.score.join('–')+'.');
    if(record(h)&&record(a))sentences.push('Récords registrados: '+e.home+' '+record(h)+'; '+e.away+' '+record(a)+'.');
    sentences.push('Esta fuente no aporta cuotas ni props para este juego.');
    e.analysis=sentences.join(' ');
    return [e];
  });
}
async function get(path,signal) {
  const r=await fetch(path,{signal,credentials:'omit'});
  if(!r.ok)throw new Error('HTTP '+r.status);
  return r.json();
}
function makeFeed(results,date,mode='live',old=null) {
  const events=[],errors=[];
  const observed=new Date().toISOString();
  for(const result of results) {
    const [conf,payload]=result;
    if(!payload) {errors.push(conf[2]);if(old?.date===date){const oldEvents=old.events.filter(e=>e.id.startsWith(conf[0]+':'));events.push(...oldEvents.map(e=>({...e, stale:true,odds:undefined,markets:undefined,book:undefined,oddsAt:undefined})));}continue;}
    if(conf[4]==='baseball') events.push(...baseball(payload,conf[1],observed,date));
    else for(const e of (payload.events||[])){const normalized=eventFromEspn(e,conf,observed,date);if(normalized)events.push(normalized);}
  }
  const unique=Array.from(new Map(events.map(x=>[x.id,x])).values()).sort((a,b)=>a.start.localeCompare(b.start));
  return {mode:mode==='live'&&errors.length===results.length?'snapshot':mode,source:'ESPN · MLB Stats API',date,updatedAt:observed, events:unique, partial:errors, supported};
}
async function loadDate(requested) {
  const date=requested||global.HEXA_FEED?.date||dayOf(Date.now());
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!dayOf(date))return false;
  let seq=++loadDate.sequence;
  loadDate.pendingDate=date;
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),8500);
  const scoreboardDate=date.replaceAll('-','');
  const confs=[...configs,['mlb','mlb','MLB',1,'baseball'],['lvbp','lvbp','LVBP',17,'baseball']];
  try {
    const entries=await Promise.all(confs.map(async c=>{
      try{return [c,await get(c[4]==='baseball'?mlb+'?sportId='+c[3]+'&startDate='+date+'&endDate='+setDate(date,1)+'&hydrate=linescore':espn+c[3]+'/scoreboard?dates='+scoreboardDate,controller.signal)];}
      catch(e){return [c,null];}
    }));
    if(seq!==loadDate.sequence)return false;
    const prev=global.HEXA_FEED;
    let next=makeFeed(entries,date,'live',prev);
    if(next.partial.length===entries.length&&prev?.date===date&&prev.mode!=='demo'){
      next={...prev,mode:'snapshot',partial:next.partial,events:prev.events.map(e=>({...e,stale:true,odds:undefined,markets:undefined,book:undefined,oddsAt:undefined}))};
    }
    global.HEXA_FEED=next;global.hexaSetFeed?.(next);
    return next.partial.length<entries.length;
  } finally {clearTimeout(timeout);if(seq===loadDate.sequence)loadDate.pendingDate=null;}
}
loadDate.sequence=0;
global.HEXA_ADAPTER={eventFromEspn,baseball,makeFeed,dayOf,american,configs};
global.hexaLoadDate=loadDate;
})(typeof window==='undefined'?globalThis:window);
