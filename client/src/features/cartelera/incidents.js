const CARD_TYPES=new Map([
  ['yellow-card','yellow'],['red-card','red'],
  ['yellow-red-card','second-yellow'],['second-yellow-card','second-yellow'],
  ['second-yellow','second-yellow'],['yellow-card-2','second-yellow'],
]);
const wordKey=value=>typeof value==='string'?value.trim().toLowerCase().replace(/[\s_]+/g,'-'):'';
const str=value=>typeof value==='string'&&value.trim()?value.trim().slice(0,120):null;

function eventKind(row,allowDetailScore=false) {
  const code=wordKey(row?.type?.type);
  const label=wordKey(row?.type?.text);
  if (row?.shootout===true || Number(row?.period?.number)===5 || /shootout|disallow|cancel|overturn/.test(code+' '+label)) return null;
  if (CARD_TYPES.has(code)||CARD_TYPES.has(label)) return CARD_TYPES.get(code)||CARD_TYPES.get(label);
  if (/second-yellow|yellow.*red|red.*yellow/.test(code+' '+label)) return 'second-yellow';
  if (row?.redCard===true) return 'red';
  if (row?.yellowCard===true) return 'yellow';
  if (row?.scoringPlay!==true || (!allowDetailScore&&!/(^|-)goal($|-)|penalty/.test(code+' '+label))) return null;
  if(row.ownGoal===true||/own-goal/.test(code+' '+label))return 'own-goal';
  if(row.penaltyKick===true||/penalty/.test(code+' '+label))return 'penalty';
  return 'goal';
}

function eventClock(row) {
  const display=String(row?.clock?.displayValue??'').trim();
  const match=display.match(/^(\d{1,3})\s*['’′]?(?:\s*\+\s*(\d{1,2})\s*['’′]?)?$/);
  if(!match) return null;
  const added=match[2]??(
    /^\d{1,2}$/.test(row?.addedClock?.displayValue??'') && Number(row.addedClock.displayValue)>0
      ?row.addedClock.displayValue:null);
  return {minute:match[1]+(added?'+'+added:'')+'′', order:Number(match[1])*100+Number(added??0)};
}

function eventFields(row,teams,allowDetailScore) {
  const kind=eventKind(row,allowDetailScore), clock=eventClock(row);
  if(!kind||!clock)return null;
  const teamId=String(row.team?.id??'');
  const team=teams.get(teamId);
  const player=str(row.participants?.[0]?.athlete?.displayName ?? row.participants?.[0]?.athlete?.shortName);
  const goal=['goal','penalty','own-goal'].includes(kind);
  const assist=kind==='goal'?str(row.participants?.[1]?.athlete?.displayName):null;
  return {
    id:row.id!=null?String(row.id):null,kind,goal,player,assist,teamId,
    side:team?.side??null,team:str(team?.label??row.team?.displayName),
    ...clock,
  };
}

export function soccerIncidents(data) {
  const match=data?.header?.competitions?.[0];
  const teams=new Map((Array.isArray(match?.competitors)?match.competitors:[]).map(row=>[
    String(row.team?.id??row.id??''),
    {side:['home','away'].includes(row.homeAway)?row.homeAway:null,label:row.team?.displayName},
  ]));
  const source=Array.isArray(data?.keyEvents)?data.keyEvents:[];
  const details=Array.isArray(match?.details)?match.details:[];
  const keyRows=source.flatMap(row=>eventFields(row,teams,false)??[]);
  const detailRows=details.flatMap(row=>eventFields(row,teams,true)??[]);
  const signature=e=>[e.goal?'goal':e.kind,e.minute,e.teamId,e.player].join('|');
  const classified=new Map(detailRows.filter(e=>e.goal).map(e=>[signature(e),e.kind]));
  const rows=[], keys=new Set(), signatures=new Set();
  for (const event of keyRows) {
    if(event.id&&keys.has(event.id))continue;
    if(event.id)keys.add(event.id);
    const sig=signature(event);
    if(!event.id&&signatures.has(sig))continue;
    signatures.add(sig);
    const kind=event.kind==='goal'?(classified.get(sig)??event.kind):event.kind;
    rows.push({...event,kind,assist:kind==='goal'?event.assist:null});
  }
  for (const event of detailRows) {
    const sig=signature(event);
    if(signatures.has(sig)) continue;
    signatures.add(sig);
    rows.push(event);
  }
  rows.sort((a,b)=>a.order-b.order);
  const scored=(Array.isArray(match?.competitors)?match.competitors:[]).reduce((sum,row)=>{
    const value=row.score?.value??row.score;
    return sum+(/^\d{1,2}$/.test(String(value??''))?Number(value):0);
  },0);
  return {
    status:rows.length?'available':scored>0||!Array.isArray(data?.keyEvents)?'empty':'no_incidents',
    incidents:rows.slice(0,100),
  };
}
