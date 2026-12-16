import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

try { process.loadEnvFile?.(); } catch { /* .env is optional in demo mode */ }

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 5173);
const oddsKey = process.env.THE_ODDS_API_KEY;

app.use(express.json({ limit: '100kb' }));

const sportKeys = {
  soccer_epl: 'Futebol',
  soccer_spain_la_liga: 'Futebol',
  soccer_italy_serie_a: 'Futebol',
  soccer_brazil_campeonato: 'Futebol',
  soccer_uefa_champs_league_women: 'Futebol',
  soccer_spain_copa_del_rey: 'Futebol',
  soccer_saudi_arabia_pro_league: 'Futebol',
  soccer_england_efl_cup: 'Futebol',
  soccer_japan_j_league: 'Futebol',
  soccer_greece_super_league: 'Futebol',
  soccer_italy_coppa_italia: 'Futebol',
  soccer_poland_ekstraklasa: 'Futebol',
  basketball_nba: 'Basquete',
  basketball_euroleague: 'Basquete',
};

function bestMarket(event) {
  const books = event.bookmakers || [];
  const rows = books.flatMap(book => (book.markets || []).flatMap(market => (market.outcomes || []).map(outcome => ({
    bookmaker: book.title, market: market.key, name: outcome.name, price: outcome.price,
  }))));
  return rows.sort((a, b) => b.price - a.price)[0] || null;
}

const marketLabels = { h2h: 'Vencedor', spreads: 'Handicap', totals: 'Total de gols/pontos', outrights: 'Futuros' };
const extraSoccerMarkets = 'double_chance,btts,btts_h1,alternate_totals,correct_score,corners_1x2,alternate_spreads_corners,alternate_totals_corners,alternate_team_totals_corners,alternate_spreads_cards,alternate_totals_cards,player_to_receive_card,halftime_fulltime,to_qualify';

function collectMarkets(event) {
  const grouped = new Map();
  for (const book of event.bookmakers || []) for (const market of book.markets || []) {
    const key = market.key;
    if (!grouped.has(key)) grouped.set(key, { key, label: marketLabels[key] || key.replaceAll('_', ' '), bookmakers: new Set(), outcomes: new Map(), lastUpdate: market.last_update || book.last_update });
    const group = grouped.get(key); group.bookmakers.add(book.title);
    for (const outcome of market.outcomes || []) {
      const current = group.outcomes.get(`${outcome.name}:${outcome.point ?? ''}`) || { name: outcome.name, point: outcome.point, odds: [] };
      current.odds.push({ bookmaker: book.title, price: outcome.price, link: book.link || null }); group.outcomes.set(`${outcome.name}:${outcome.point ?? ''}`, current);
    }
  }
  return [...grouped.values()].map(group => {
    const bucketKey = point => group.key.includes('spread') && point !== undefined ? `spread:${Math.abs(Number(point))}` : String(point ?? 'default');
    const outcomes = [...group.outcomes.values()].map(outcome => {
      const best = [...outcome.odds].sort((a, b) => b.price - a.price)[0];
      const implied = outcome.odds.reduce((sum, odd) => sum + (1 / odd.price), 0) / outcome.odds.length;
      return { ...outcome, best, implied };
    });
    const buckets = new Map();
    for (const outcome of outcomes) {
      const bucket = bucketKey(outcome.point);
      buckets.set(bucket, (buckets.get(bucket) || 0) + outcome.implied);
    }
    return {
      ...group,
      bookmakers: [...group.bookmakers],
      outcomes: outcomes.map(outcome => {
        const bucket = bucketKey(outcome.point);
        const consensusProbability = outcome.implied / (buckets.get(bucket) || outcome.implied);
        const edge = consensusProbability * outcome.best.price - 1;
        const bucketSize = outcomes.filter(item => bucketKey(item.point) === bucket).length;
        return { ...outcome, consensusProbability, fairPrice: 1 / consensusProbability, edge, bucketSize };
      }),
    };
  });
}

function bestOpportunity(markets) {
  return markets.flatMap(market => market.outcomes.map(outcome => ({ market, outcome })))
    .filter(({ market, outcome }) => market.bookmakers.length >= 2 && outcome.bucketSize >= 2 && outcome.best.price >= 1.5 && outcome.best.price <= 2.25 && outcome.consensusProbability >= 0.55 && outcome.edge >= 0.03 && outcome.edge <= 0.15)
    .sort((a, b) => b.outcome.edge - a.outcome.edge)[0] || null;
}

function normalize(event, sportKey) {
  const markets = collectMarkets(event);
  const opportunity = bestOpportunity(markets);
  const best = opportunity ? { name: `${opportunity.market.label} · ${opportunity.outcome.name}`, price: opportunity.outcome.best.price, bookmaker: opportunity.outcome.best.bookmaker } : bestMarket(event);
  const model = opportunity ? opportunity.outcome.consensusProbability : null;
  return {
    id: event.id,
    sport: sportKeys[sportKey] || (sportKey.startsWith('basketball') ? 'Basquete' : 'Futebol'),
    league: event.sport_title || sportKey,
    time: new Date(event.commence_time).toLocaleString('pt-BR', { timeZone: 'Europe/Copenhagen', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
    home: event.home_team,
    away: event.away_team,
    initials: `${event.home_team.slice(0, 2).toUpperCase()} / ${event.away_team.slice(0, 2).toUpperCase()}`,
    status: 'Agendado',
    market: best?.name || 'Mercado principal',
    odd: best?.price || 1.0,
    model,
    confidence: opportunity ? (model >= 0.65 ? 'Alta' : 'Média') : 'Sem sinal',
    note: opportunity ? `Consenso de ${opportunity.market.bookmakers.length} casas; edge ${(opportunity.outcome.edge * 100).toFixed(1)}%; odd justa ${opportunity.outcome.fairPrice.toFixed(2)}` : 'Sem consenso suficiente dentro da faixa conservadora',
    markets,
    source: 'The Odds API',
    sourceUpdatedAt: new Date().toISOString(),
    commenceAt: event.commence_time,
    dateKey: copenhagenDate(event.commence_time),
    sportKey,
  };
}

function copenhagenDate(value) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen' }).format(new Date(value));
}

app.get('/api/status', (_req, res) => res.json({ mode: oddsKey ? 'live' : 'demo', provider: oddsKey ? 'The Odds API' : 'Demo local', updatedAt: new Date().toISOString() }));

app.get('/api/events/:sport/:eventId/odds', async (req, res) => {
  if (!oddsKey) return res.json({ mode: 'demo', markets: [] });
  try {
    const url = new URL(`https://api.the-odds-api.com/v4/sports/${req.params.sport}/events/${req.params.eventId}/odds`);
    url.searchParams.set('apiKey', oddsKey); url.searchParams.set('regions', process.env.ODDS_API_REGIONS || 'eu'); url.searchParams.set('markets', process.env.ODDS_API_EXTRA_MARKETS || extraSoccerMarkets); url.searchParams.set('oddsFormat', 'decimal'); url.searchParams.set('includeLinks', 'true');
    const response = await fetch(url);
    if (!response.ok) return res.status(502).json({ mode: 'error', markets: [], message: `Mercados especiais indisponíveis (${response.status})` });
    const payload = await response.json();
    res.json({ mode: 'live', markets: collectMarkets(payload), updatedAt: new Date().toISOString() });
  } catch (error) { res.status(502).json({ mode: 'error', markets: [], message: error.message }); }
});

app.get('/api/games', async (req, res) => {
  if (!oddsKey) return res.json({ mode: 'demo', games: [] });
  const requested = String(req.query.sport || 'all');
  const dateMode = String(req.query.date || 'today');
  const keys = requested === 'basketball' ? Object.keys(sportKeys).filter(key => key.startsWith('basketball_')) : requested === 'soccer' ? Object.keys(sportKeys).filter(key => key.startsWith('soccer_')) : Object.keys(sportKeys);
  try {
    const responses = await Promise.allSettled(keys.map(async key => {
      const url = new URL(`https://api.the-odds-api.com/v4/sports/${key}/odds`);
      url.searchParams.set('apiKey', oddsKey); url.searchParams.set('regions', process.env.ODDS_API_REGIONS || 'eu'); url.searchParams.set('markets', process.env.ODDS_API_MARKETS || 'h2h'); url.searchParams.set('oddsFormat', 'decimal');
      const response = await fetch(url);
      if (!response.ok) throw new Error(`The Odds API respondeu ${response.status}`);
      const events = await response.json();
      const today = copenhagenDate(new Date());
      return { key, games: events.filter(event => dateMode === 'today' ? copenhagenDate(event.commence_time) === today : dateMode === 'all' || dateMode === 'upcoming').map(event => normalize(event, key)) };
    }));
    const successful = responses.filter(result => result.status === 'fulfilled').map(result => result.value);
    const failed = responses.filter(result => result.status === 'rejected');
    const games = successful.flatMap(result => result.games);
    if (!successful.length && failed.length) return res.status(502).json({ mode: 'error', date: copenhagenDate(new Date()), games: [], message: failed[0].reason?.message || 'Não foi possível consultar a The Odds API.' });
    res.json({ mode: 'live', date: copenhagenDate(new Date()), games: games.sort((a, b) => new Date(a.commenceAt) - new Date(b.commenceAt)), warnings: failed.length ? [`${failed.length} liga(s) não responderam`] : [] });
  } catch (error) {
    res.status(502).json({ mode: 'error', message: error.message, games: [] });
  }
});

const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
app.use(vite.middlewares);
app.use(express.static(path.join(__dirname, 'dist')));
app.use((_req, res) => res.sendFile(path.join(__dirname, 'dist', 'index.html')));
app.listen(port, () => console.log(`ODDS LAB em http://localhost:${port} · ${oddsKey ? 'LIVE' : 'DEMO'}`));
