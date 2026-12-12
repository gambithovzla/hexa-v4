import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soccerIncidents } from './incidents.js';
import { createExtrasReader } from './extras.js';

const team={id:'83',displayName:'Barcelona'};
const other={id:'99',displayName:'Málaga'};
const participant=displayName=>({athlete:{displayName}});
const play=(id,kind,time,player,more={})=>({
  id,type:{type:kind},clock:{displayValue:time},team,
  scoringPlay:kind.startsWith('goal')||kind==='penalty---scored',
  participants:player?[participant(player)]:[],...more,
});
const match=(keyEvents,details=[],score=0)=>({
  header:{competitions:[{competitors:[
    {id:'99',team:other,homeAway:'home',score:'0'},{id:'83',team,homeAway:'away',score},
  ],details}]},keyEvents,
});

test('chronological goals, assists, cards, stoppage minute, team and deduplication',()=>{
  const g1=play('1','goal',"15'",'Fermín López',{participants:[participant('Fermín López'),participant('Raphinha')]});
  const header=play('2','goal---header',"33'",'Fermín López');
  const card=play('3','yellow-card',"45'+2'",'Alfonso Herrero',{team:other});
  const penalty=play('4','goal---penalty',"45'+4'",'Raphinha');
  const {status,incidents}=soccerIncidents(match([card,penalty,header,g1,g1],[g1,header,penalty],3));
  assert.equal(status,'available');
  assert.deepEqual(incidents.map(x=>[x.minute,x.kind,x.player,x.assist,x.side]),
    [['15′','goal','Fermín López','Raphinha','away'],['33′','goal','Fermín López',null,'away'],
     ['45+2′','yellow','Alfonso Herrero',null,'home'],['45+4′','penalty','Raphinha',null,'away']]);
});

test('a cancelled goal, shootout goal, missed penalty and shot never become goals',()=>{
  const out=soccerIncidents(match([
    play('1','goal---disallowed',"2'",'No'),
    play('2','goal',"120'",'No',{shootout:true}),
    play('3','goal',"120'",'No',{period:{number:5}}),
    play('4','penalty---missed',"50'",'No'),
    play('5','shot---on-target',"53'",'No'),
    play('6','goal',"55'",'No',{scoringPlay:false}),
    play('7','second-yellow-card',"60'",'Sí'),
    play('8','red-card',"67'",'También'),
  ]));
  assert.deepEqual(out.incidents.map(x=>x.kind),['second-yellow','red']);
});

test('header detail fills missing scoring events and supplies own-goal classification',()=>{
  const own=play('1','goal',"30'",'Un jugador');
  const onlyDetail={...play('2','goal',"36'",'Otro'),id:undefined,type:undefined};
  const out=soccerIncidents(match([own],[{...own,ownGoal:true},onlyDetail],2));
  assert.deepEqual(out.incidents.map(x=>x.kind),['own-goal','goal']);
});

test('unavailable feed does not imply a scoreless match',()=>{
  assert.equal(soccerIncidents(match([],[],2)).status,'empty');
  assert.equal(soccerIncidents(match(undefined)).status,'empty');
  assert.equal(soccerIncidents(match([])).status,'no_incidents');
});

test('incidence refresh is deduplicated and retains previous data on timeout',async()=>{
  let calls=0, clock=0;
  const reader=createExtrasReader({
    now:()=>clock,
    incidents:async()=>++calls===1?{status:'available',incidents:['goal'],observedAt:'2026-12-12T18:00:00Z'}:{status:'error'},
  });
  const load=()=>reader.load('incidents','laliga:401882770','2026-12-12');
  await Promise.all([load(),load()]);
  clock+=1000;
  await load();
  assert.equal(calls,1);
  clock+=60000;
  await load();
  assert.equal(calls,2);
  assert.deepEqual(reader.state('incidents','laliga:401882770','2026-12-12').incidents,['goal']);
  assert.equal(reader.state('incidents','laliga:401882770','2026-12-12').stale,true);
});
