import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCarteleraPropsService, matchCarteleraEvent, normalizeCarteleraProps } from '../cartelera-props.js';
import { createExtrasReader, normalizedProps, rosterStats } from '../../../client/src/features/cartelera/extras.js';

// Synthetic fixtures only; never use these as actual prices.
const now=Date.parse('2026-12-12T17:20:00Z');
const start='2026-12-12T17:30:00Z';
const eventId='epl:11111111';
const providerId='abc00000';
const date='2026-12-12';
const game={home:'Manchester City',away:'Chelsea',start};
const bookmakerMatch={id:providerId,home_team:'Man City',away_team:'Chelsea',commence_time:start};
const markets={player_shots_on_target:'Remates a puerta',player_goal_scorer_anytime:'Anota'};
const slate={events:[{id:'11111111',date:start,status:{type:{state:'pre'}},competitions:[{
  competitors:[{homeAway:'home',team:{displayName:game.home}},{homeAway:'away',team:{displayName:game.away}}],
}]}]};
const raw={id:providerId,bookmakers:[
 {key:'mocka',title:'Libro ficticio A',last_update:'2026-12-12T17:18:00Z',markets:[
  {key:'player_shots_on_target', outcomes:[
   {name:'Over',description:'Jugador de prueba',price:1.7,point:1.5},
   {name:'Under',description:'Jugador de prueba',price:2.2,point:1.5},
   {name:'Over',description:'Jugador de prueba',price:3.7,point:2.5},
  ]},
  {key:'player_goal_scorer_anytime', last_update:'2026-12-12T17:19:00Z', outcomes:[{name:'Jugador de prueba', price:2.5}]},
 ]},
 {key:'mockb',title:'Libro ficticio B',markets:[{key:'player_shots_on_target',outcomes:[
  {name:'Under',description:'Jugador de prueba',price:2.3,point:1.5},
  {name:'Over',description:'Jugador de prueba',price:1.6,point:0.5},
  {name:'Over',description:'Jugador inválido',price:0,point:0.5},
 ]}]},
]};
function setup({enabled=true,outcome=raw,cap='6',providerStatus=200}={}) {
  const calls=[];
  const env={CARTELERA_PROPS_ENABLED:String(enabled),CARTELERA_PROPS_DAILY_LOOKUPS:cap,ODDS_API_KEY:'FAKE_TEST_ONLY'};
  const fetcher=async input=>{
    const u=new URL(input); calls.push(u);
    if(u.hostname==='site.api.espn.com') return Response.json(slate);
    if(u.pathname.endsWith('/events'))return Response.json([bookmakerMatch]);
    return Response.json(outcome,{status:providerStatus});
  };
  return { calls, read:createCarteleraPropsService({env,fetcher,now:()=>now}) };
}
test('normalization only pairs same bookmaker, player, market and line; retains a true Yes-only price',()=>{
 const result=normalizeCarteleraProps(raw,markets);
 const find=(provider,key,line)=>result.find(o=>o.provider===provider&&o.marketKey===key&&o.line===line);
 const a=find('Libro ficticio A','player_shots_on_target',1.5);
 assert.deepEqual(a.prices,{over:1.7,under:2.2});
 assert.equal(a.updatedAt,'2026-12-12T17:18:00.000Z');
 assert.deepEqual(find('Libro ficticio B','player_shots_on_target',1.5).prices,{under:2.3});
 assert.deepEqual(find('Libro ficticio A','player_shots_on_target',2.5).prices,{over:3.7});
 const yes=find('Libro ficticio A','player_goal_scorer_anytime',null);
 assert.deepEqual(yes.prices,{yes:2.5});
 assert.equal(yes.updatedAt,'2026-12-12T17:19:00.000Z');
 assert.deepEqual(normalizedProps({props:[yes]})[0].options,[{label:'Sí',price:2.5}]);
});
test('date plus both teams match event securely; reject reversed and ambiguous events',()=>{
 assert.equal(matchCarteleraEvent([bookmakerMatch],game,'epl'),providerId);
 assert.equal(matchCarteleraEvent([{...bookmakerMatch,away_team:'Manchester City',home_team:'Chelsea'}],game,'epl'),null);
 assert.equal(matchCarteleraEvent([bookmakerMatch,{...bookmakerMatch,id:'def00000',commence_time:'2026-12-12T17:37:00Z'}],game,'mlb'),null);
});
test('disabled, unsupported, malformed and outside-window never call upstream',async()=>{
 const { calls, read }=setup({enabled:false});
 assert.equal((await read({eventId,date})).status,'disabled');
 assert.equal((await read({eventId:'arg:11111111',date})).status,'unsupported');
 assert.equal((await read({eventId,date:'2026-11-12'})).status,'outside_window');
 assert.equal((await read({eventId,date:'2026-02-30'})).status,'invalid');
 assert.equal((await read({eventId:'http://localhost',date})).status,'invalid');
 assert.equal(calls.length,0);
});
test('on demand fetch uses real provider path, one region and two markets; coalesces and caches',async()=>{
 const { calls, read }=setup();
 const values=await Promise.all([read({eventId,date}),read({eventId,date}),read({eventId,date})]);
 assert.equal(values[0].status,'available');assert.deepEqual(values[0],values[1]);
 assert.equal(calls.length,3);assert.equal(calls[0].searchParams.has('apiKey'),false);
 const query=calls[2].searchParams;
 assert.equal(query.get('regions'),'us');
 assert.deepEqual(query.get('markets').split(','),Object.keys(markets));
 assert.equal(query.get('oddsFormat'),'decimal');
 assert.equal((await read({eventId,date})).status,'available');assert.equal(calls.length,3);
 assert(!JSON.stringify(values).includes('FAKE_TEST_ONLY'));
});
test('empty, provider error and daily cap are distinct; a capped request avoids paid endpoint',async()=>{
 const missing=setup({outcome:{id:providerId,bookmakers:[]}});
 assert.equal((await missing.read({eventId,date})).status,'empty');
 const broken=setup({providerStatus:503});
 assert.equal((await broken.read({eventId,date})).status,'error');
 const limit=setup({cap:'0'});
 assert.equal((await limit.read({eventId,date})).status,'rate_limit');
 assert.equal(limit.calls.length,2);
});
test('player roster reads numeric published stats only and does not fill missing stats',()=>{
 const data={rosters:[{team:{displayName:'Equipo ficticio'},roster:[
  {athlete:{displayName:'Jugador A'},starter:true,stats:[{name:'shotsOnTarget',value:0},{name:'totalShots',value:'3'},{name:'totalGoals',value:'-'}]},
 ]}]};
 assert.deepEqual(rosterStats(data),[{team:'Equipo ficticio',players:[{player:'Jugador A',starter:true,values:{shotsOnTarget:0,totalShots:3}}]}]);
 assert.deepEqual(rosterStats({rosters:null}),[]);
});
test('client reads only when requested; keeps props responses per fixture and caches',async()=>{
 const events=[];
 let calls=0;
 const reader=createExtrasReader({now:()=>now,props:async()=>{calls++;return {status:'signin'};},notify:(...a)=>events.push(a)});
 assert.equal(reader.state('props',eventId,date).status,'idle');
 assert.equal(calls,0);
 await reader.load('props',eventId,date);
 assert.equal(reader.state('props',eventId,date).status,'signin');
 await reader.load('props',eventId,date);
 await reader.load('props',eventId,date,true);
 assert.equal(calls,2);
 assert.equal(reader.state('props','epl:22222222',date).status,'idle');
 assert(events.every(e=>e[0]==='props'&&e[1]===eventId&&e[2]===date));
});
