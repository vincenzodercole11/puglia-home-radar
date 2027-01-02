import React, { useState } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  CloudUpload,
  Plus,
  Send,
  Settings,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { REMINDER_KINDS } from '../data/taxonomy';
import {
  EnrichedListing,
  ReminderKind,
  SavedAlertRule,
  TelegramConfig,
  TelegramReminder,
} from '../types';
import { zonesLabel } from '../utils/zones';
import { formatEur } from '../utils/alertEngine';
import { detectTelegramChatId, sendTelegramMessage } from '../utils/telegram';

interface TelegramCenterModalProps {
  isOpen: boolean;
  initialListing?: EnrichedListing | null;
  reminders: TelegramReminder[];
  alertRules: SavedAlertRule[];
  config: TelegramConfig;
  listings: EnrichedListing[];
  onClose: () => void;
  onAddReminder: (rem: Omit<TelegramReminder, 'id' | 'createdAt' | 'sent'>) => void;
  onToggleReminderDone: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onTriggerReminderNow: (rem: TelegramReminder) => Promise<void>;
  onSendDigestNow: () => Promise<void>;
  onDeleteAlertRule: (id: string) => void;
  onSaveConfig: (cfg: TelegramConfig) => void;
  onSyncToGitHub: () => Promise<void>;
}

export const TelegramCenterModal: React.FC<TelegramCenterModalProps> = ({
  isOpen,
  initialListing,
  reminders,
  alertRules,
  config,
  listings,
  onClose,
  onAddReminder,
  onToggleReminderDone,
  onDeleteReminder,
  onTriggerReminderNow,
  onSendDigestNow,
  onDeleteAlertRule,
  onSaveConfig,
  onSyncToGitHub,
}) => {
  const [tab, setTab] = useState<'reminders' | 'rules' | 'settings'>('reminders');

  // New reminder form
  const defaultDue = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16);
  const [title, setTitle] = useState<string>(
    initialListing
      ? `Ricontattare agenzia per ${initialListing.title}`
      : ''
  );
  const [kind, setKind] = useState<ReminderKind>(
    initialListing?.auctionDate ? 'scadenza_asta_proposta' : 'ricontatto_agenzia'
  );
  const [dueAt, setDueAt] = useState<string>(defaultDue);
  const [selectedListingId, setSelectedListingId] = useState<string>(initialListing?.id || '');
  const [targetPrice, setTargetPrice] = useState<string>(
    initialListing ? String(Math.round(initialListing.currentPrice * 0.93)) : ''
  );
  const [notes, setNotes] = useState<string>('');
  const [repeat, setRepeat] = useState<'once' | 'daily' | 'weekly'>('once');

  // Settings form state
  const [localCfg, setLocalCfg] = useState<TelegramConfig>(config);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  React.useEffect(() => {
    setLocalCfg(config);
  }, [config]);

  React.useEffect(() => {
    if (initialListing) {
      setTitle(`Valutare offerta / visita: ${initialListing.title}`);
      setSelectedListingId(initialListing.id);
      setTargetPrice(String(Math.round(initialListing.currentPrice * 0.93)));
      setKind(initialListing.auctionDate ? 'scadenza_asta_proposta' : 'ricontatto_agenzia');
      setTab('reminders');
    }
  }, [initialListing]);

  if (!isOpen) return null;

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const linked = listings.find((l) => l.id === selectedListingId);
    onAddReminder({
      title: title.trim(),
      kind,
      dueAt: new Date(dueAt).toISOString(),
      listingId: linked?.id,
      listingTitle: linked?.title,
      municipality: linked?.municipality || 'BAT & Salento',
      targetPrice: targetPrice ? Number(targetPrice) : undefined,
      notes: notes.trim() || undefined,
      repeat,
    });
    setTitle('');
    setNotes('');
    setStatusMsg({ type: 'ok', text: 'Reminder programmato! Verrà notificato su Telegram alla scadenza.' });
  };

  const handleDetectChatId = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await detectTelegramChatId(localCfg.botToken);
    setBusy(false);
    if (res.ok && res.chatId) {
      const updated = { ...localCfg, chatId: res.chatId };
      setLocalCfg(updated);
      onSaveConfig(updated);
      setStatusMsg({
        type: 'ok',
        text: `Chat ID rilevato automaticamente (${res.chatId} - ${res.chatTitle}) e salvato!`,
      });
    } else {
      setStatusMsg({ type: 'err', text: res.error || 'Impossibile rilevare Chat ID' });
    }
  };

  const handleTestTelegram = async () => {
    setBusy(true);
    setStatusMsg(null);
    onSaveConfig(localCfg);
    const res = await sendTelegramMessage(
      localCfg.botToken,
      localCfg.chatId,
      `✅ <b>Puglia Home Radar Connesso!</b>\nMonitoraggio attivo su <b>Provincia BAT</b> e <b>Salento</b>.\nRiceverai qui alert sui ribassi di prezzo, aste in scadenza e i tuoi reminder programmati.`
    );
    setBusy(false);
    if (res.ok) {
      setStatusMsg({ type: 'ok', text: 'Messaggio di test inviato con successo su Telegram!' });
    } else {
      setStatusMsg({ type: 'err', text: res.error || 'Invio fallito' });
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Centro Telegram · Reminder & Alert Automatici
              </h2>
              <p className="text-xs text-slate-400">
                Notifiche istantanee dal browser + cron job automatico 24/7 su GitHub Actions
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/50 px-5 py-2">
          <div className="flex gap-2">
            <button
              onClick={() => setTab('reminders')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                tab === 'reminders'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Reminder ({reminders.filter((r) => !r.sent).length})
            </button>
            <button
              onClick={() => setTab('rules')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                tab === 'rules'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              Regole Alert ({alertRules.length})
            </button>
            <button
              onClick={() => setTab('settings')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                tab === 'settings'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Bot Token & GitHub Sync
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <button
              onClick={onSendDigestNow}
              className="flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Send className="h-3.5 w-3.5" />
              Invia Digest BAT & Salento Ora
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`mx-5 mt-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
              statusMsg.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {tab === 'reminders' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Create Reminder Form */}
              <form
                onSubmit={handleCreateReminder}
                className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-4 lg:col-span-5"
              >
                <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                  <Plus className="h-4 w-4 text-amber-400" />
                  Nuovo Reminder su Telegram
                </div>

                <div>
                  <label className="mb-1 block text-slate-400">Titolo Promemoria</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Es. Chiamare agenzia Trani per offerta 205k"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-slate-400">Tipologia</label>
                    <select
                      value={kind}
                      onChange={(e) => setKind(e.target.value as ReminderKind)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    >
                      {(Object.keys(REMINDER_KINDS) as ReminderKind[]).map((k) => (
                        <option key={k} value={k}>
                          {REMINDER_KINDS[k].emoji} {REMINDER_KINDS[k].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">Ripetizione</label>
                    <select
                      value={repeat}
                      onChange={(e) => setRepeat(e.target.value as 'once' | 'daily' | 'weekly')}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    >
                      <option value="once">Singola volta</option>
                      <option value="daily">Ogni giorno</option>
                      <option value="weekly">Ogni settimana</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-slate-400">Data e Ora Alert</label>
                    <input
                      type="datetime-local"
                      required
                      value={dueAt}
                      onChange={(e) => setDueAt(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">Target Prezzo € (opz.)</label>
                    <input
                      type="number"
                      value={targetPrice}
                      onChange={(e) => setTargetPrice(e.target.value)}
                      placeholder="Es. 195000"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-slate-400">Collega a Immobile Monitorato</label>
                  <select
                    value={selectedListingId}
                    onChange={(e) => setSelectedListingId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    <option value="">— Nessun immobile specifico (generale) —</option>
                    {listings.map((l) => (
                      <option key={l.id} value={l.id}>
                        [{l.municipality}] {l.title.slice(0, 42)} ({formatEur(l.currentPrice)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-slate-400">Note operative / Domande per agenzia</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Es. Verificare conformità urbanistica, spese condominiali, margine trattativa..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-slate-950 transition hover:bg-amber-400"
                >
                  ⏰ Programma Reminder Telegram
                </button>
              </form>

              {/* Active Reminders List */}
              <div className="space-y-2.5 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    Agenda Reminder & Scadenze ({reminders.length})
                  </span>
                  {config.githubPat && (
                    <button
                      onClick={onSyncToGitHub}
                      className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                      Sincronizza con Cron GitHub
                    </button>
                  )}
                </div>

                {reminders.length === 0 ? (
                  <div className="rounded-2xl border border-slate-800 bg-slate-950 p-8 text-center text-slate-400">
                    Nessun reminder attivo. Creane uno a sinistra o clicca "Reminder Telegram" da qualsiasi immobile sulla mappa.
                  </div>
                ) : (
                  reminders.map((rem) => {
                    const meta = REMINDER_KINDS[rem.kind];
                    return (
                      <div
                        key={rem.id}
                        className={`rounded-xl border p-3.5 transition ${
                          rem.sent
                            ? 'border-slate-800 bg-slate-950/50 opacity-65'
                            : 'border-slate-700/80 bg-slate-950'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                {meta.emoji} {meta.label}
                              </span>
                              <span className="text-[11px] font-semibold text-sky-300">
                                🗓️ {new Date(rem.dueAt).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}
                              </span>
                              {rem.repeat !== 'once' && (
                                <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] text-violet-300">
                                  {rem.repeat === 'daily' ? 'Giornaliero' : 'Settimanale'}
                                </span>
                              )}
                              {rem.sent && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  ✓ Inviato
                                </span>
                              )}
                            </div>
                            <div className="mt-1 font-bold text-white">{rem.title}</div>
                            {rem.targetPrice && (
                              <div className="mt-0.5 text-[11px] text-emerald-400">
                                Target offerta: <strong>{formatEur(rem.targetPrice)}</strong>
                              </div>
                            )}
                            {rem.notes && (
                              <p className="mt-1 text-[11px] text-slate-400">{rem.notes}</p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() => onTriggerReminderNow(rem)}
                              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                              title="Invia subito questo reminder su Telegram"
                            >
                              <Send className="inline h-3 w-3 mr-1" />
                              Invia
                            </button>
                            <button
                              onClick={() => onToggleReminderDone(rem.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-emerald-400"
                              title="Segna completato / da inviare"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => onDeleteReminder(rem.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                              title="Elimina reminder"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-3">
              <p className="text-slate-300">
                Ogni regola salvata dalla barra filtri viene verificata ad ogni aggiornamento dei provider per inviarti automaticamente su Telegram nuovi ribassi o nuovi annunci sotto soglia €/mq.
              </p>
              {alertRules.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-6 text-center text-slate-400">
                  Nessuna regola personalizzata salvata. Imposta i tuoi filtri a sinistra e clicca <strong>"Salva Filtro come Alert Telegram"</strong>.
                </div>
              ) : (
                alertRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-3.5"
                  >
                    <div>
                      <div className="font-bold text-white">{rule.name}</div>
                      <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-400">
                        <span>Area: <strong className="text-slate-200">{zonesLabel(rule.macroAreas ?? (rule.macroArea === 'all' ? [] : [rule.macroArea]))}</strong></span>
                        {rule.municipality && <span>Comune: <strong className="text-slate-200">{rule.municipality}</strong></span>}
                        {rule.maxPrice && <span>Max: <strong className="text-slate-200">{formatEur(rule.maxPrice)}</strong></span>}
                        {rule.maxEurSqm && <span>Max €/mq: <strong className="text-slate-200">{formatEur(rule.maxEurSqm)}/mq</strong></span>}
                      </div>
                    </div>
                    <button
                      onClick={() => onDeleteAlertRule(rule.id)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Telegram Bot Config */}
              <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-4">
                <h3 className="text-sm font-bold text-white">1. Connessione Bot Telegram</h3>
                <ol className="list-decimal space-y-1 pl-4 text-[11px] text-slate-400">
                  <li>Apri Telegram, cerca <strong>@BotFather</strong> e invia <code>/newbot</code> per ottenere il <strong>Bot Token</strong>.</li>
                  <li>Apri la chat col tuo nuovo bot e premi <strong>Avvia</strong> (<code>/start</code>).</li>
                  <li>Incolla il Token qui sotto e clicca <strong>Rileva Chat ID</strong>.</li>
                </ol>

                <div>
                  <label className="mb-1 block text-slate-400">Telegram Bot Token</label>
                  <input
                    type="password"
                    value={localCfg.botToken}
                    onChange={(e) => setLocalCfg({ ...localCfg, botToken: e.target.value })}
                    placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-slate-400">Telegram Chat ID</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={localCfg.chatId}
                      onChange={(e) => setLocalCfg({ ...localCfg, chatId: e.target.value })}
                      placeholder="Es. 123456789 o -100..."
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDetectChatId}
                      className="flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 font-semibold text-amber-200 hover:bg-amber-500/25"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Rileva Chat ID
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 pt-1 text-slate-300">
                  <input
                    type="checkbox"
                    checked={localCfg.autoNotifyDrops}
                    onChange={(e) =>
                      setLocalCfg({ ...localCfg, autoNotifyDrops: e.target.checked })
                    }
                    className="rounded border-slate-700"
                  />
                  Invia automaticamente su Telegram quando registro/rilevo un nuovo ribasso
                </label>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveConfig(localCfg);
                      setStatusMsg({ type: 'ok', text: 'Configurazione salvata nel browser!' });
                    }}
                    className="flex-1 rounded-xl bg-amber-500 py-2 font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Salva Impostazioni
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleTestTelegram}
                    className="flex-1 rounded-xl border border-sky-500/40 bg-sky-500/20 py-2 font-bold text-sky-200 hover:bg-sky-500/30"
                  >
                    ✈️ Test Messaggio
                  </button>
                </div>
              </div>

              {/* GitHub Actions 24/7 Cloud Sync */}
              <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-4">
                <h3 className="text-sm font-bold text-white">
                  2. Cron 24/7 su GitHub Actions (Senza Server)
                </h3>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  Il repository include il workflow <code>.github/workflows/monitor-and-telegram.yml</code> che gira automaticamente ogni ora su GitHub, controlla nuovi annunci, variazioni di prezzo e reminder in scadenza e invia gli alert su Telegram anche a PC spento.
                  Aggiungi nei <strong>Repository Secrets</strong> su GitHub:
                  <code className="ml-1 text-amber-300">TELEGRAM_BOT_TOKEN</code> e{' '}
                  <code className="text-amber-300">TELEGRAM_CHAT_ID</code>.
                </p>

                <div className="border-t border-slate-800 pt-2">
                  <div className="mb-2 font-semibold text-slate-300">
                    Sync Diretto dalla Web App al Repo GitHub (Opzionale)
                  </div>
                  <p className="mb-2 text-[11px] leading-relaxed text-slate-400">
                    Token GitHub e Bot Token restano solo su questo dispositivo e non vengono salvati nel cloud. Se il repository è pubblico, note e prezzi obiettivo dei reminder non vengono inviati.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={localCfg.githubOwner || ''}
                      onChange={(e) => setLocalCfg({ ...localCfg, githubOwner: e.target.value })}
                      placeholder="GitHub User (es. vincenzodercole11)"
                      className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={localCfg.githubRepo || ''}
                      onChange={(e) => setLocalCfg({ ...localCfg, githubRepo: e.target.value })}
                      placeholder="Repo (es. puglia-home-radar)"
                      className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                    />
                  </div>
                  <input
                    type="password"
                    value={localCfg.githubPat || ''}
                    onChange={(e) => setLocalCfg({ ...localCfg, githubPat: e.target.value })}
                    placeholder="GitHub Fine-Grained PAT (permesso Contents: Read & Write)"
                    className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSaveConfig(localCfg);
                      onSyncToGitHub();
                    }}
                    className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <CloudUpload className="h-4 w-4" />
                    Salva & Sincronizza Annunci/Reminder sul Repo GitHub
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
