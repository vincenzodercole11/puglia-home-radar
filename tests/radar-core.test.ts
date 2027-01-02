import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore modulo JS usato dal cron
import * as core from '../scripts/lib/radar-core.mjs';

const now = new Date('2027-01-10T12:00:00Z');
const town = {
  municipality: 'Trani', macroArea: 'bat', subZone: 'bat_costa', province: 'BT',
  lat: 41.27, lng: 16.41, seaKm: 0.3, avgEurSqm: 2150,
};
type Ad = { id: number; price: number; mq?: number; rooms?: number; desc?: string; auction?: boolean };

const casaHtml = (ads: Ad[]) => {
  const state = {
    search: {
      list: ads.map((a) => ({
        id: a.id, uri: `/immobili/${a.id}/`, description: a.desc ?? 'Casa "bella"', isAuction: a.auction,
        features: { price: { marker: { originalPrice: a.price } }, mq: a.mq ?? 100, rooms: a.rooms ?? 4 },
        geoInfos: { region: 'Puglia' },
      })),
    },
  };
  return `<script>window.__INITIAL_STATE__ = JSON.parse(${JSON.stringify(JSON.stringify(state))});</script>`;
};
const subitoHtml = (ads: Ad[]) => {
  const items = ads.map((a) => ({
    urn: `id:ad:x:list:${a.id}`, subject: 'Casa', body: a.desc ?? 'Casa', date: '2027-01-09 10:00:00',
    urls: { default: `https://www.subito.it/a-${a.id}.htm` },
    features: {
      '/price': { values: [{ key: String(a.price) }] }, '/size': { values: [{ key: String(a.mq ?? 100) }] },
      '/room': { values: [{ value: String(a.rooms ?? 4) }] },
    },
  }));
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: { pageProps: { initialState: { items: { originalList: items } } } },
  })}</script>`;
};
const casa = (ads: Ad[], at = now) => core.parseCasaPage(casaHtml(ads), town, 3, at);
const subito = (ads: Ad[], at = now) => core.parseSubitoPages([subitoHtml(ads)], town, 2, at);
const seed = (ads: Ad[]) => core.reconcileListings([], [casa(ads)], now).listings;
const later = (h: number) => new Date(now.getTime() + h * 3600_000);

test('sceglie i migliori per €/mq ma legge tutta la pagina', () => {
  const p = casa([1, 2, 3, 4, 5].map((i) => ({ id: i, price: 50000 * i })));
  assert.equal(p.ads.length, 5);
  assert.deepEqual(p.candidateIds, ['casa-1', 'casa-2', 'casa-3']);
});

test('un annuncio scalzato dai primi resta seguito con il suo storico', () => {
  const first = seed([{ id: 1, price: 100000 }]);
  const cheaper = [2, 3, 4].map((i) => ({ id: i, price: 60000 }));
  const r = core.reconcileListings(first, [casa([{ id: 1, price: 90000 }, ...cheaper])], later(1));
  const kept = r.listings.find((l: any) => l.id === 'casa-1');
  assert.equal(kept.status, 'active');
  assert.deepEqual(kept.priceHistory.map((h: any) => h.price), [100000, 90000]);
  assert.equal(r.drops.length, 1);
  assert.equal(r.drops[0].oldPrice, 100000);
  assert.equal(r.added.length, 3);
});

test('se il portale non risponde non cambia nulla', () => {
  const first = seed([{ id: 1, price: 100000 }]);
  const r = core.reconcileListings(first, [core.parseCasaPage(null, town)], later(500));
  assert.equal(r.missing.length, 0);
  const out = core.applyPresence(r.listings, r.missing, new Map(), later(24 * 90));
  assert.equal(out[0].status, 'active');
});

test('assente: non rilevato dopo 48 ore, rimosso se la pagina non esiste, eliminato dopo 60 giorni', () => {
  const first = seed([{ id: 1, price: 100000 }]);
  const run = (list: any[], h: number, res?: string) => {
    const r = core.reconcileListings(list, [casa([{ id: 9, price: 700000 }], later(h))], later(h));
    return core.applyPresence(r.listings, r.missing, new Map(res ? [['casa-1', res]] : []), later(h));
  };
  assert.equal(run(first, 5)[0].status, 'active');
  const notSeen = run(first, 49);
  assert.equal(notSeen[0].status, 'not_seen');
  assert.equal(run(notSeen, 60, 'online')[0].status, 'active');
  const removed = run(first, 5, 'gone');
  assert.equal(removed[0].status, 'removed');
  assert.equal(run(removed, 24 * 59).length, 1);
  assert.equal(run(removed, 24 * 61).length, 0);

  const back = core.reconcileListings(removed, [casa([{ id: 1, price: 100000 }])], later(6));
  assert.equal(back.listings[0].isBackOnMarket, true);
  assert.equal(back.added.length, 0);
});

test('un prezzo diverso su un altro portale non è un ribasso', () => {
  const r = core.reconcileListings([], [subito([{ id: 7, price: 94000 }]), casa([{ id: 1, price: 100000 }])], now);
  assert.equal(r.listings.length, 1);
  const [l] = r.listings;
  assert.equal(l.providers.length, 2);
  assert.equal(l.currentPrice, 94000);
  assert.equal(l.initialPrice, 94000);
  // alla scansione successiva è ancora un solo annuncio, senza falsi alert
  const again = core.reconcileListings(r.listings, [subito([{ id: 7, price: 94000 }]), casa([{ id: 1, price: 100000 }])], later(1));
  assert.deepEqual([again.listings.length, again.drops.length, again.added.length, again.missing.length], [1, 0, 0, 0]);
});

test('gli annunci aggiunti a mano non vengono mai toccati', () => {
  const custom = { id: 'bmk-1', isCustomWatchlist: true, municipality: 'Trani', providers: [{ provider: 'idealista', url: 'x', price: 1 }] };
  const r = core.reconcileListings([custom], [casa([{ id: 1, price: 100000 }])], now);
  assert.deepEqual(r.listings[0], custom);
});

test('classificazione: nessuna caratteristica inventata, stato grezzo riconosciuto', () => {
  assert.deepEqual(core.extractFeatures('Trilocale', 'a pochi passi dal lungomare'), []);
  assert.deepEqual(core.extractFeatures('Attico', 'splendida vista mare'), ['vista_mare']);
  assert.equal(core.classifyCondition('Vieste', 'Fabbricato allo stato grezzo con vista mare'), 'grezzo_rudere');
  assert.equal(core.classifyCondition('Casa', 'completamente ristrutturata'), 'nuovo_ristrutturato');
});

test('regole: il ribasso minimo non blocca i nuovi annunci', () => {
  const [item] = seed([{ id: 1, price: 100000 }]);
  const rule = { active: true, macroArea: 'bat', maxPrice: 120000, minDropPct: 8, categories: [] };
  assert.equal(core.matchesAnyRule(item, [rule], { type: 'new' }), true);
  assert.equal(core.matchesAnyRule(item, [rule], { type: 'drop', dropPct: 5 }), false);
  assert.equal(core.matchesAnyRule(item, [{ ...rule, maxPrice: 90000 }], { type: 'new' }), false);
  assert.equal(core.matchesAnyRule(item, [{ ...rule, categories: ['villa'] }], { type: 'new' }), false);
});

test('messaggio nuovi annunci: HTML sicuro e sotto il limite di Telegram', () => {
  const [l] = seed([{ id: 1, price: 100000 }]);
  const long = { ...l, title: '<b>&'.repeat(27) };
  const msg = core.formatNewListingsMessage(Array(20).fill(long));
  assert.ok(msg.includes('altri 12'));
  assert.ok(!msg.includes('<b>&<'));
  assert.ok(msg.replace(/<[^>]+>/g, '').replace(/&\w+;/g, '.').length < 4096);
});

test('verifica della pagina: nel dubbio non si dichiara rimosso', () => {
  const page = (status: number, url: string, html: string | null) => core.interpretAdPage({ status, url, html }, '42');
  assert.equal(page(404, 'x/42', null), 'gone');
  assert.equal(page(403, 'x/42', null), 'unknown');
  assert.equal(page(200, 'x/vendita', 'ok'), 'unknown');
  assert.equal(page(200, 'x/42', 'ok'), 'online');
});

test('promemoria ricorrente: prossima scadenza sempre futura', () => {
  const rem = { dueAt: '2027-01-01T08:00:00Z', repeat: 'daily' };
  assert.equal(core.nextDueAt(rem, now), '2027-01-11T08:00:00.000Z');
  assert.equal(core.nextDueAt({ ...rem, repeat: 'once' }, now), null);
});

test('preferenze push: ogni tipo si spegne da solo e l’interruttore generale spegne tutto', () => {
  const [item] = seed([{ id: 1, price: 100000 }]);
  const all = core.pushFilter();
  assert.deepEqual([all.drop(item, 1), all.newListing(item), all.reminders, all.digest], [true, true, true, true]);

  const noDrops = core.pushFilter({ prefs: { drops: false } });
  assert.deepEqual([noDrops.drop(item, 50), noDrops.newListing(item), noDrops.digest], [false, true, true]);

  const off = core.pushFilter({ prefs: { enabled: false } });
  assert.deepEqual([off.drop(item, 50), off.newListing(item), off.reminders, off.digest], [false, false, false, false]);

  const picky = core.pushFilter({ prefs: { minDropPct: 10, categories: ['villa'] } });
  assert.equal(picky.drop({ ...item, category: 'villa' }, 9), false);
  assert.equal(picky.drop({ ...item, category: 'villa' }, 10), true);
  assert.equal(picky.drop(item, 50), false);

  const zone = core.pushFilter({ rules: [{ active: true, macroArea: 'terra_di_bari' }] });
  assert.equal(zone.newListing(item), false);
});

test('una regola può coprire più zone', () => {
  const [item] = seed([{ id: 1, price: 100000 }]);
  const rule = (macroAreas: string[]) => ({ active: true, macroArea: 'all', macroAreas });
  assert.equal(core.matchesRule(item, rule(['terra_di_bari', 'bat']), { type: 'new' }), true);
  assert.equal(core.matchesRule(item, rule(['terra_di_bari', 'gargano_daunia']), { type: 'new' }), false);
  assert.equal(core.matchesRule(item, rule([]), { type: 'new' }), true);
});

test('scansione dei portali solo nelle fasce 8, 12, 16 e 20 italiane', () => {
  const due = (last: string | null, now: string) => core.isScanDue(last, new Date(now));
  // Inverno: le 8 italiane sono le 7 UTC
  assert.equal(due('2027-01-01T19:12:00Z', '2027-01-02T06:12:00Z'), false);
  assert.equal(due('2027-01-01T19:12:00Z', '2027-01-02T07:12:00Z'), true);
  assert.equal(due('2027-01-02T07:12:00Z', '2027-01-02T10:59:00Z'), false);
  assert.equal(due('2027-01-02T07:12:00Z', '2027-01-02T11:00:00Z'), true);
  // Job in ritardo: la fascia non va persa
  assert.equal(due('2027-01-02T11:12:00Z', '2027-01-02T17:40:00Z'), true);
  // Estate: le 8 italiane sono le 6 UTC
  assert.equal(due('2027-07-01T18:12:00Z', '2027-07-02T06:12:00Z'), true);
  assert.equal(due(null, '2027-01-02T03:00:00Z'), true);
});
