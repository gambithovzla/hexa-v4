/**
 * Read-only player lines, one independently verified event at a time.
 * Uses HEXA's existing The Odds API key on the server. No automatic polling.
 */
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
const MLB = 'https://statsapi.mlb.com/api/v1/schedule';
const ODDS = 'https://api.the-odds-api.com/v4/sports/';
const HOUR = 60 * 60 * 1000;
const TTL = 3 * 60 * 1000;
const STATES = { pre: 'upcoming', in: 'live', post: 'finished', Preview: 'upcoming', Live: 'live', Final: 'finished' };
const FOOTBALL = { player_shots_on_target: 'Remates a puerta', player_goal_scorer_anytime: 'Anota en cualquier momento' };
const CATALOG = Object.freeze({
  epl: { path: 'soccer/eng.1', odds: 'soccer_epl', markets: FOOTBALL },
  laliga: { path: 'soccer/esp.1', odds: 'soccer_spain_la_liga', markets: FOOTBALL },
  nfl: { path: 'football/nfl', odds: 'americanfootball_nfl', markets: { player_pass_yds: 'Yardas de pase', player_anytime_td: 'Anota touchdown' } },
  nba: { path: 'basketball/nba', odds: 'basketball_nba', markets: { player_points: 'Puntos', player_assists: 'Asistencias' } },
  'nhl-espn': { path: 'hockey/nhl', odds: 'icehockey_nhl', markets: { player_shots_on_goal: 'Tiros a portería', player_goal_scorer_anytime: 'Anota en cualquier momento' } },
  mlb: { odds: 'baseball_mlb', markets: { batter_hits: 'Hits del bateador', pitcher_strikeouts: 'Ponches del lanzador' } },
});
const YES_MARKETS = new Set(['player_goal_scorer_anytime', 'player_anytime_td']);
const norm = (name) => String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\b(?:cf|afc|fc|cd|ud|rcd)\b/g, '').replace(/[^a-z0-9]/g, '');
const ALIASES = Object.freeze({
  mancity: 'manchestercity', manutd: 'manchesterunited', wolves: 'wolverhamptonwanderers',
  brightonhovealbion: 'brightonandhovealbion', brighton: 'brightonandhovealbion',
  bournemouth: 'bournemouth', nottinghamforest: 'nottinghamforest', nottmforest: 'nottinghamforest',
  athleticbilbao: 'athleticclub',
  celta: 'celtavigo', realsociedad: 'realsociedad', betis: 'realbetis',
  santanderracing: 'racingsantander', racingdesantander: 'racingsantander',
  racingclubdesantander: 'racingsantander', rcsracingdesantander: 'racingsantander',
  angels: 'losangelesangels', oaklandathletics: 'athletics', sacramentoathletics: 'athletics',
});
const teamKey = (s) => { const k=norm(s); return Object.hasOwn(ALIASES,k) ? ALIASES[k] : k; };
const fmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Lima' });
const iso = (s) => { if(s==null || s==='') return null; const t=Date.parse(s); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const nice = (value) => typeof value === 'string' ? value.trim().slice(0, 100) : '';
const deniedState = (value) => /postpon|cancel|abandon|suspend|delayed/i.test(String(value ?? ''));
function limaDay(time) {
  const f = Object.fromEntries(fmt.formatToParts(new Date(time)).map(({type,value})=>[type,value]));
  return f.year+'-'+f.month+'-'+f.day;
}

// A stable ±hour match for ordinary start-time differences, but never mix
// two games from the same pair of teams (e.g. an MLB doubleheader).
export function matchCarteleraEvent(events, game, type) {
  const start=Date.parse(game.start), home=teamKey(game.home), away=teamKey(game.away);
  if (!home || !away || !Number.isFinite(start) || !Array.isArray(events)) return null;
  const max = type==='mlb' ? HOUR : 2 * HOUR;
  const hits=events.flatMap((e) => {
    const delta=Math.abs(Date.parse(e.commence_time)-start);
    return teamKey(e.home_team)===home && teamKey(e.away_team)===away && delta<=max && /^[a-z0-9]{8,64}$/i.test(e.id ?? '') ? [{id:e.id, delta}] : [];
  }).sort((a,b)=>a.delta-b.delta);
  if (!hits.length || (hits[1] && hits[1].delta-hits[0].delta<15*60*1000)) return null;
  return hits[0].id;
}

// Only join opposite sides from the exact same bookmaker, player and line.
// Keep single-side odds when they are the only published price.
export function normalizeCarteleraProps(payload, markets) {
  const offers = new Map();
  for (const book of Array.isArray(payload?.bookmakers) ? payload.bookmakers : []) {
    const provider = nice(book.title || book.key);
    if (!provider) continue;
    for (const market of Array.isArray(book.markets) ? book.markets : []) {
      if (!Object.hasOwn(markets, market.key)) continue;
      const yesMarket = YES_MARKETS.has(market.key);
      const updatedAt = iso(market.last_update) || iso(book.last_update);
      for (const o of Array.isArray(market.outcomes) ? market.outcomes : []) {
        const name = nice(o.name), price = Number(o.price);
        if (!Number.isFinite(price) || price <= 1 || price > 10000) continue;
        const lower = name.toLowerCase(), named = nice(o.description), labels = ['yes','no','over','under'];
        const namedLower=named.toLowerCase();
        const side = yesMarket ? (lower==='no'||namedLower==='no'?'no':'yes') : lower;
        if (!name || (!yesMarket && !['over','under'].includes(side))) continue;
        const player = named && !labels.includes(namedLower) ? named : (yesMarket && !labels.includes(lower) ? name : '');
        const line = yesMarket ? null : (o.point==null || o.point==='' ? NaN : Number(o.point));
        if (!player || (!yesMarket && !Number.isFinite(line))) continue;
        const groupKey = JSON.stringify([book.key || provider, market.key, player, line]);
        const offer = offers.get(groupKey) ?? { player, market: markets[market.key], marketKey:market.key, line, provider, updatedAt, prices:{} };
        offer.prices[side] = price;
        offers.set(groupKey, offer);
      }
    }
  }
  return Array.from(offers.values()).sort((a,b)=>a.player.localeCompare(b.player) || a.market.localeCompare(b.market) || a.provider.localeCompare(b.provider)).slice(0, 600);
}
function requestJson(fetcher, url, opts={}) {
  return fetcher(url,{...opts,signal:AbortSignal.timeout(6500)}).then(async (res) => {
    if (!res.ok) {
      const err = new Error('upstream'); err.code = res.headers.get('x-requests-remaining')==='0'?429:res.status; throw err;
    }
    return res.json();
  });
}
function windowMemo(now) {
  const memo=new Map(), pending=new Map();
  return (key, fn, ttl=TTL) => {
    const hit=memo.get(key);
    if (hit && hit.until>now()) return Promise.resolve(hit.value);
    if (pending.has(key)) return pending.get(key);
    const wait=Promise.resolve().then(fn).then((value)=>{
      if(memo.size>=150) memo.delete(memo.keys().next().value);
      memo.set(key,{value,until:now()+ttl});return value;
    }).finally(()=>pending.delete(key));
    pending.set(key,wait);
    return wait;
  };
}
const wrap = (status, props=[], observedAt=null) => ({status, ...(status==='available'?{source:'The Odds API'}:{}), observedAt, props});
export function createCarteleraPropsService({
  env=process.env, fetcher=globalThis.fetch, now=Date.now,
} = {}) {
  const scoreboard = windowMemo(now), matchList = windowMemo(now), playerOdds = windowMemo(now);
  let dayKey='', spent=0;
  function reserve() {
    const day=limaDay(now()); if(dayKey!==day){dayKey=day;spent=0;}
    const raw=Number.parseInt(env.CARTELERA_PROPS_DAILY_LOOKUPS ?? '6',10);
    const max=Number.isFinite(raw)?Math.max(0,Math.min(raw,12)):6;
    if(spent>=max)return false;
    spent++;
    return true;
  }
  return async ({eventId,date}={}) => {
    const found = typeof eventId==='string' && /^(epl|laliga|nfl|nba|nhl-espn|mlb|por|arg|lvbp):(\d{5,14})$/.exec(eventId);
    const anchor = typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date+'T05:00:00Z') : NaN;
    if (!found || !Number.isFinite(anchor) || new Date(anchor).toISOString().slice(0,10)!==date) return wrap('invalid');
    const [,type,id]=found, conf=CATALOG[type];
    if (!conf) return wrap('unsupported');
    const today=Date.parse(limaDay(now())+'T05:00:00Z');
    if (anchor<today-24*HOUR || anchor>today+3*24*HOUR) return wrap('outside_window');
    if (env.CARTELERA_PROPS_ENABLED!=='true' || !env.ODDS_API_KEY) return wrap('disabled');
    try {
      const game=await scoreboard(eventId+':'+date, async ()=>{
        if (type==='mlb') {
          const q=new URLSearchParams({sportId:'1',date});
          const data=await requestJson(fetcher,MLB+'?'+q);
          if (!Array.isArray(data?.dates)) throw Error('invalid_schedule');
          const game=data.dates.flatMap(d=>d.games??[]).find(e=>String(e.gamePk)===id);
          if(!game || deniedState(game.status?.detailedState))return null;
          return {start:iso(game.gameDate),home:nice(game.teams?.home?.team?.name),away:nice(game.teams?.away?.team?.name),status:STATES[game.status?.abstractGameState]};
        }
        const q=new URLSearchParams({dates:date.replaceAll('-','')});
        const data=await requestJson(fetcher,ESPN+conf.path+'/scoreboard?'+q);
        if(!Array.isArray(data?.events))throw Error('invalid_schedule');
        const event=data.events.find(e=>String(e.id)===id);
        const c=event?.competitions?.[0], s=(event?.status || c?.status)?.type;
        if(!c || !s || deniedState(s.detail || s.name))return null;
        return {start:iso(c.startDate || event.date || c.date),home:nice(c.competitors?.find(t=>t.homeAway==='home')?.team?.displayName),
          away:nice(c.competitors?.find(t=>t.homeAway==='away')?.team?.displayName),status:STATES[s.state]};
      }, 60 * 1000);
      if (!game?.status || !game.start || limaDay(Date.parse(game.start))!==date || !game.home || !game.away) return wrap('no_event');
      if (game.status==='finished') return wrap('finished');
      const apiKey=env.ODDS_API_KEY;
      const bracket = { commenceTimeFrom:new Date(anchor-2*HOUR).toISOString().replace('.000Z','Z'), commenceTimeTo:new Date(anchor+26*HOUR).toISOString().replace('.000Z','Z') };
      const events=await matchList(type+'|'+date,()=>requestJson(fetcher,ODDS+conf.odds+'/events?'+new URLSearchParams({apiKey,...bracket})));
      if (!Array.isArray(events)) throw Error('invalid_match_list');
      const bookEvent=matchCarteleraEvent(events,game,type);
      if(!bookEvent) return wrap('no_event');
      return await playerOdds(conf.odds+':'+bookEvent, async ()=>{
        if(!reserve())return wrap('rate_limit');
        const q=new URLSearchParams({apiKey,regions:'us',markets:Object.keys(conf.markets).join(','),oddsFormat:'decimal',dateFormat:'iso'});
        const raw=await requestJson(fetcher,ODDS+conf.odds+'/events/'+encodeURIComponent(bookEvent)+'/odds?'+q);
        if(raw?.id!==bookEvent || !Array.isArray(raw?.bookmakers))throw Error('invalid_odds');
        const items=normalizeCarteleraProps(raw,conf.markets);
        return wrap(items.length?'available':'empty',items,new Date(now()).toISOString());
      }, game.status==='live'?60*1000:TTL);
    } catch (err) {
      if(err.code===429 || err.code===402)return wrap('rate_limit');
      return wrap('error');
    }
  };
}
