import { soccerIncidents } from './incidents.js';
const SPORT = Object.freeze({ epl:'eng.1', laliga:'esp.1', por:'por.1', arg:'arg.1' });
export const SOCCER_STAT_COLUMNS = [
  ['totalShots','Remates','REM'], ['shotsOnTarget','A puerta','AP'], ['totalGoals','Goles','G'],
  ['goalAssists','Asistencias','ASI'], ['yellowCards','Amarillas','TA'], ['foulsCommitted','Faltas','FAL'],
];
export const PROP_SIDES = {over:'Más de',under:'Menos de',yes:'Sí',no:'No'};
const endpoint = '/api/cartelera/props';
const nonempty = (x) => typeof x==='string' && x.trim() ? x.trim().slice(0,100) : null;

export function rosterStats(data) {
  if (!Array.isArray(data?.rosters)) return [];
  return data.rosters.slice(0,2).flatMap(({team,roster})=>{
    const name=nonempty(team?.displayName || team?.shortDisplayName);
    if (!name || !Array.isArray(roster)) return [];
    const players=roster.slice(0,50).flatMap(row=>{
      const player=nonempty(row.athlete?.displayName);
      if (!player) return [];
      const values={};
      for (const stat of Array.isArray(row.stats) ? row.stats : []) {
        if (!SOCCER_STAT_COLUMNS.some(([key])=>key===stat.name)) continue;
        const n=stat.value??stat.displayValue;
        if (n!=null&&/^\d+$/.test(String(n))) values[stat.name]=Number(n);
      }
      return [{player, starter:row.starter===true, values}];
    });
    players.sort((a,b)=>Number(b.starter)-Number(a.starter));
    return players.length?[{team:name,players}]:[];
  });
}

export function normalizedProps(data) {
  if(!Array.isArray(data?.props)) return [];
  return data.props.slice(0,600).flatMap(row=>{
    const player=nonempty(row.player), market=nonempty(row.market), provider=nonempty(row.provider);
    if (!player || !market || !provider || (row.line!==null&&!Number.isFinite(row.line))) return [];
    const options=Object.keys(PROP_SIDES).flatMap(side=>{
      const price=row.prices?.[side];
      if (typeof price!=='number'||!Number.isFinite(price)||price<=1 || (row.line===null&&['under','over'].includes(side)) || (row.line!==null&&['yes','no'].includes(side))) return [];
      return [{label:PROP_SIDES[side]+(row.line===null?'':' '+row.line),price}];
    });
    return options.length ? [{player,market,provider,options,updatedAt:typeof row.updatedAt==='string'?row.updatedAt:null}] : [];
  });
}

async function fetchSoccerSummary(eventId,signal,select) {
  const [key,id,extra]=String(eventId).split(':');
  if(extra!==undefined||!Object.hasOwn(SPORT,key)||!/^\d{5,14}$/.test(id??''))return {status:'unsupported'};
  const q=new URLSearchParams({event:id});
  const url='https://site.api.espn.com/apis/site/v2/sports/soccer/'+SPORT[key]+'/summary?'+q;
  const options={signal,redirect:'error',credentials:'omit',cache:'no-store'};
  const isJson=response=>response?.headers.get('content-type')?.includes('application/json');
  // Deployments can read the public summary on their own origin when a browser
  // or local network blocks cross-origin requests. Never send session headers.
  let r;
  if(import.meta.env?.PROD){
    try{r=await fetch('/api/cartelera/partido/'+SPORT[key]+'/'+id,options);}catch{}
  }
  if(!r?.ok||!isJson(r))r=await fetch(url,options);
  if (!r.ok||!isJson(r)) return {status:r.status===404?'empty':'error'};
  const data=await r.json();
  // Ignore data returned for a different fixture, even if the upstream answered 200.
  if (String(data?.header?.id ?? data?.header?.competitions?.[0]?.id)!==id) return {status:'error'};
  return {...select(data),source:'ESPN',observedAt:new Date().toISOString()};
}

const fetchPlayers=(id,signal)=>fetchSoccerSummary(id,signal,data=>{
  const teams=rosterStats(data);
  return {status:teams.length?'available':'empty',teams};
});
const fetchIncidents=(id,signal)=>fetchSoccerSummary(id,signal,soccerIncidents);

async function fetchProps(eventId,date,signal) {
  const session=localStorage.getItem('hexa_token');
  if (!session) return {status:'signin'};
  const base=(import.meta.env?.VITE_API_URL || (import.meta.env?.DEV ? 'http://localhost:3001' : window.location.origin));
  const url=new URL(endpoint.replace(/^\//,''),base.replace(/\/$/,'')+'/');
  if (url.protocol!=='https:' && !(import.meta.env?.DEV&&url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))) return {status:'error'};
  url.search=new URLSearchParams({eventId,date});
  const resp=await fetch(url,{
    signal, redirect:'error', credentials:'omit', cache:'no-store',
    headers:{Authorization:'Bearer '+session, Accept:'application/json'},
  });
  // Frontend and backend can be deployed independently; a static SPA rewrite
  // or a missing backend route must never be mistaken for an empty odds feed.
  if (resp.status===401) return {status:'signin'};
  if (resp.status===403) return {status:'forbidden'};
  if (resp.status===404) return {status:'not_deployed'};
  if (resp.status===429) return {status:'rate_limit'};
  if (!resp.headers.get('content-type')?.includes('application/json')) return {status:resp.ok?'not_deployed':'error'};
  const data=await resp.json();
  if (data.status==='available' && resp.ok) {
    const props=normalizedProps(data);
    return {status:props.length?'available':'empty',props,source:'The Odds API',observedAt:data.observedAt};
  }
  const known=['disabled','rate_limit','error','empty','no_event','finished','outside_window','unsupported'];
  return {status:known.includes(data.status)?data.status:'error'};
}

export function createExtrasReader({props=fetchProps,players=fetchPlayers,incidents=fetchIncidents,now=Date.now, notify=()=>{}}={}) {
  const cache=new Map();
  const keyFor=(kind,id,date)=>kind+'|'+id+'|'+date;
  const sizeLimit=80;
  return {
    columns:SOCCER_STAT_COLUMNS,
    state(kind,id,date){return cache.get(keyFor(kind,id,date))?.data||{status:'idle'};},
    async load(kind,id,date,force=false) {
      const key=keyFor(kind,id,date), prev=cache.get(key);
      if (prev?.pending || (!force&&prev?.expires>now())) return;
      if (!prev && cache.size>=sizeLimit) cache.delete(cache.keys().next().value);
      const retained=kind==='incidents'&&prev?.data?.observedAt?prev.data:null;
      cache.set(key,{data:retained||{status:'loading'},expires:0,pending:true});
      if(!retained)notify(kind,id,date);
      let data;
      try {
        const signal=AbortSignal.timeout(kind==='props'?22000:8500);
        data=await (kind==='props'?props(id,date,signal):kind==='incidents'?incidents(id,signal):players(id,signal));
      } catch { data={status:'error'}; }
      if (!data?.status) data={status:'error'};
      if (retained&&data.status==='error') data={...retained,stale:true};
      cache.set(key,{data,expires:now()+(kind==='props'?60000:30000)});
      notify(kind,id,date);
    },
  };
}

if(typeof window!=='undefined') {
  window.hexaExtras=createExtrasReader({notify:(kind,id,date)=>window.dispatchEvent(new CustomEvent('hexa-extras-update',{detail:{kind,id,date}}))});
  window.dispatchEvent(new Event('hexa-extras-ready'));
}
