import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EnrichedListing, FilterState, PropertyListing, TelegramReminder, UserWorkspaceSnapshot } from '../src/types';
import { enrichListing, filterAndSortListings } from '../src/utils/alertEngine';
import { mergeListings } from '../src/utils/listingMerge';
import { advanceReminder } from '../src/utils/reminders';
import { mergeIntoRemoteListings, redactReminder } from '../src/utils/telegram';
import { toggleZone, ZONES } from '../src/utils/zones';
import { mergeLocalSecrets, stripCloudSecrets } from '../src/utils/workspaceSecrets';

const live = (price: number, extra: Partial<PropertyListing> = {}): PropertyListing => ({
  id: 'casa-1', title: 'Casa', macroArea: 'bat', subZone: 'bat_costa', province: 'BT', municipality: 'Trani',
  microZone: 'Centro', lat: 41, lng: 16, seaDistanceKm: 1, category: 'appartamento', condition: 'abitabile',
  strategies: [], features: [], sqm: 100, rooms: 3, bathrooms: 1, currentPrice: price, initialPrice: price,
  listedAt: '2026-12-01', zoneBenchmarkEurSqm: 2000, primaryProvider: 'casait',
  providers: [{ provider: 'casait', url: 'u', price, agencyName: 'A', lastChecked: '2027-01-01T00:00:00Z' }],
  priceHistory: [{ date: '2026-12-01', price, provider: 'casait' }], description: '', ...extra,
});

const workspace = (botToken: string, githubPat: string): UserWorkspaceSnapshot => ({
  favorites: ['a'], userMetaMap: {}, customListings: [], reminders: [], alertRules: [], updatedAt: '',
  telegramCfg: { botToken, githubPat, chatId: '42', autoNotifyDrops: true, digestFrequency: 'daily' },
});

test('i token non vengono mai inviati al cloud', () => {
  const sent = JSON.stringify(stripCloudSecrets(workspace('BOT-SECRET', 'PAT-SECRET')));
  assert.ok(!sent.includes('SECRET'));
  assert.ok(sent.includes('"chatId":"42"'));
});

test('scaricare dal cloud non cancella i token del dispositivo', () => {
  const merged = mergeLocalSecrets(stripCloudSecrets(workspace('x', 'y')), workspace('BOT', 'PAT'));
  assert.equal(merged.telegramCfg.botToken, 'BOT');
  assert.equal(merged.telegramCfg.githubPat, 'PAT');
});

test('il prezzo registrato a mano vale finché il portale non cambia prezzo', () => {
  const edited = live(95000, {
    previousPrice: 100000, livePriceAtEdit: 100000,
    priceHistory: [...live(100000).priceHistory, { date: '2026-12-20', price: 95000, provider: 'casait', note: 'telefonata' }],
  });
  assert.equal(mergeListings([live(100000)], [edited])[0].currentPrice, 95000);
  assert.equal(enrichListing(mergeListings([live(100000)], [edited])[0]).currentPrice, 95000);
  const [updated] = mergeListings([live(85000)], [edited]);
  assert.equal(updated.currentPrice, 85000);
  assert.ok(updated.priceHistory.some((h) => h.note === 'telefonata'));
});

test('gli annunci non più online si vedono solo se seguiti o richiesti', () => {
  const gone = enrichListing(live(100000, { status: 'removed' }));
  const base = {
    search: '', sellerFilter: 'all', macroAreas: [], provinces: [], subZone: 'all', municipality: '', providers: [],
    categories: [], conditions: [], strategies: [], features: [], alertFilters: [], crmStage: 'all', hideDiscarded: true,
    showUnlisted: false, minPrice: '', maxPrice: '', maxEurSqm: '', minSqm: '', minRooms: '', maxSeaDistanceKm: '',
    onlyWithAlerts: false, onlyFavorites: false, sortBy: 'deal_score',
  } as FilterState;
  const count = (f: FilterState, fav: string[] = [], l: EnrichedListing[] = [gone]) =>
    filterAndSortListings(l, f, new Set(fav)).length;
  assert.equal(count(base), 0);
  assert.equal(count(base, ['casa-1']), 1);
  assert.equal(count({ ...base, showUnlisted: true }), 1);
});

test('a parità di prezzo un grezzo vale meno di un abitabile', () => {
  const score = (condition: PropertyListing['condition']) => enrichListing(live(100000, { condition })).dealScore;
  assert.ok(score('grezzo_rudere') < score('abitabile'));
});

test('sync sul repo: lo storico del cron resta intatto e le note restano private', () => {
  const custom = live(1, { id: 'bmk-1', isCustomWatchlist: true });
  const merged = mergeIntoRemoteListings([live(100000)], [custom, live(1)]);
  assert.deepEqual(merged.map((l) => [l.id, l.currentPrice]), [['bmk-1', 1], ['casa-1', 100000]]);
  const rem = { id: 'r', title: 't', notes: 'segreto', targetPrice: 5 } as TelegramReminder;
  assert.deepEqual(redactReminder(rem), { id: 'r', title: 't' });
});

test('un promemoria settimanale resta attivo dopo l’invio', () => {
  const rem = { id: 'r', dueAt: '2027-01-04T08:00:00Z', repeat: 'weekly', sent: false } as TelegramReminder;
  const next = advanceReminder(rem, new Date('2027-01-04T08:01:00Z'));
  assert.equal(next.sent, false);
  assert.equal(next.dueAt, '2027-01-11T08:00:00.000Z');
});

test('zone: scelta multipla, e tutte selezionate equivale a nessun filtro', () => {
  assert.deepEqual(toggleZone(['salento_ionico_leuca'], 'bat'), ['bat', 'salento_ionico_leuca']);
  assert.deepEqual(toggleZone(['bat'], 'bat'), []);
  const all = ZONES.map((z) => z.id);
  assert.equal(all.length, 7);
  assert.deepEqual(toggleZone(all.slice(0, 6), all[6]), []);
});
