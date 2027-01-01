import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { DIRECT_LATEST_APK_URL, NativeAppInfo, RemoteReleaseInfo } from '../utils/appUpdater';
import {
  enableAndSubscribePwaPush,
  getPwaNotificationStatus,
  sendLocalPwaNotification,
} from '../utils/pwaPush';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface MobileAppModalProps {
  isOpen: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  isNativeAndroid: boolean;
  nativeInfo: NativeAppInfo | null;
  latestRelease: RemoteReleaseInfo | null;
  autoUpdateApk: boolean;
  isCheckingUpdate: boolean;
  updateProgressPct: number | null;
  lastHourlySyncLabel: string;
  onClose: () => void;
  onTriggerPwaInstall: () => Promise<void>;
  onToggleAutoUpdateApk: (val: boolean) => void;
  onCheckAndUpdateNow: () => Promise<void>;
  onRefreshListingsNow: () => void;
}

export const MobileAppModal: React.FC<MobileAppModalProps> = ({
  isOpen,
  installPrompt,
  isStandalone,
  isNativeAndroid,
  nativeInfo,
  latestRelease,
  autoUpdateApk,
  isCheckingUpdate,
  updateProgressPct,
  lastHourlySyncLabel,
  onClose,
  onTriggerPwaInstall,
  onToggleAutoUpdateApk,
  onCheckAndUpdateNow,
  onRefreshListingsNow,
}) => {
  const [pushPerm, setPushPerm] = useState<string>('default');
  const [pushSubJson, setPushSubJson] = useState<string>(
    () => localStorage.getItem('phr_webpush_sub_v1') || ''
  );
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [copiedSub, setCopiedSub] = useState<boolean>(false);

  useEffect(() => {
    const st = getPwaNotificationStatus();
    setPushPerm(st.permission);
  }, [isOpen]);

  if (!isOpen) return null;

  const hasNewerApk =
    isNativeAndroid &&
    nativeInfo &&
    latestRelease &&
    latestRelease.versionCode > nativeInfo.versionCode;

  const handleEnablePush = async () => {
    setPushMsg(null);
    const res = await enableAndSubscribePwaPush();
    setPushPerm(res.permission);
    if (res.ok) {
      if (res.subscriptionJson) setPushSubJson(res.subscriptionJson);
      setPushMsg('✅ Notifiche Push attivate sul dispositivo! Ti abbiamo appena inviato una notifica di prova.');
    } else {
      setPushMsg(res.error || 'Impossibile attivare le notifiche');
    }
  };

  const handleTestPush = async () => {
    const ok = await sendLocalPwaNotification(
      '📉 Test Alert Puglia Radar',
      'Esempio ribasso rilevato (-12% · 1.380 €/mq). Tocca per aprire Puglia Radar!'
    );
    if (ok) {
      setPushMsg('🔔 Notifica di sistema inviata!');
    } else {
      await handleEnablePush();
    }
  };

  return (
    <div className="fixed inset-0 z-[1350] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <img
              src="./icons/icon-192.png"
              alt="Puglia Radar"
              className="h-10 w-10 rounded-xl border border-emerald-500/40 object-cover shadow-md"
            />
            <div>
              <h2 className="text-base font-bold text-white">
                App Mobile, Push PWA & Auto-Update · Puglia Radar
              </h2>
              <p className="text-xs text-slate-400">
                Aggiornamento annunci automatico <strong>ogni ora</strong> · Ultimo sync: {lastHourlySyncLabel}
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

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Hourly Live Feed Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5">
            <div className="text-sky-200">
              🔄 <strong>Scansione Annunci Puglia: Ogni Ora (24/7)</strong> · Dati live:{' '}
              <strong>{lastHourlySyncLabel}</strong>
            </div>
            <button
              onClick={onRefreshListingsNow}
              className="flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 font-bold text-slate-950 hover:bg-sky-400"
            >
              <RefreshCw className="h-3 w-3" />
              Ricarica Annunci
            </button>
          </div>

          {/* PWA Push Notifications Card */}
          <div className="space-y-2.5 rounded-2xl border border-amber-500/40 bg-slate-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">
                  Notifiche Push Dirette dalla PWA (Android & iPhone iOS 16.4+)
                </h3>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  pushPerm === 'granted'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {pushPerm === 'granted' ? '✓ ATTIVE' : 'DA ATTIVARE'}
              </span>
            </div>

            <p className="leading-relaxed text-slate-400">
              Ricevi notifiche native di sistema direttamente dall’app <strong>Puglia Radar</strong>{' '}
              per i reminder in scadenza e ogni volta che la scansione oraria rileva nuovi ribassi
              di prezzo. <em>(Su iPhone funziona dopo aver aggiunto la PWA alla schermata Home).</em>
            </p>

            {pushMsg && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                {pushMsg}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={handleEnablePush}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 font-extrabold text-slate-950 hover:bg-amber-400"
              >
                <BellRing className="h-3.5 w-3.5" />
                {pushPerm === 'granted' ? 'Ri-sincronizza Push PWA' : 'Attiva Notifiche Push (1-Tap)'}
              </button>

              {pushPerm === 'granted' && (
                <button
                  onClick={handleTestPush}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-slate-200 hover:bg-slate-800"
                >
                  🔔 Invia Notifica Test
                </button>
              )}

              {pushSubJson && (
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(`[${pushSubJson}]`);
                    setCopiedSub(true);
                    setTimeout(() => setCopiedSub(false), 3000);
                  }}
                  className="flex items-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 font-semibold text-sky-200 hover:bg-sky-500/20"
                  title="Incolla questo valore nel GitHub Secret WEB_PUSH_SUBSCRIPTIONS per ricevere Push VAPID anche ad app completamente chiusa"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedSub ? 'Token Push Copiato!' : 'Copia Token Cloud Push (24/7)'}
                </button>
              )}
            </div>
            {pushSubJson && (
              <p className="text-[10px] text-slate-500">
                Opzionale per Push a PWA chiusa: incolla il token copiato nel Secret GitHub{' '}
                <code className="text-amber-300">WEB_PUSH_SUBSCRIPTIONS</code> così il cron orario di
                GitHub Actions invierà Web Push VAPID dirette al tuo telefono oltre a Telegram.
              </p>
            )}
          </div>

          {isNativeAndroid && nativeInfo && (
            <div className="space-y-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>
                    App Nativa Android attiva · Versione installata:{' '}
                    <strong>
                      v{nativeInfo.versionName} (build {nativeInfo.versionCode})
                    </strong>
                  </span>
                </div>
                {latestRelease && (
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    Ultima su GitHub: v{latestRelease.versionName}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-500/20 pt-2.5">
                <label className="flex items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={autoUpdateApk}
                    onChange={(e) => onToggleAutoUpdateApk(e.target.checked)}
                    className="rounded border-slate-700"
                  />
                  Scarica e installa automaticamente nuove versioni all’avvio
                </label>

                <button
                  onClick={onCheckAndUpdateNow}
                  disabled={isCheckingUpdate || updateProgressPct !== null}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                  {hasNewerApk
                    ? `Aggiorna a v${latestRelease?.versionName}`
                    : 'Controlla Aggiornamenti Ora'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Option 1: Native Android APK */}
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-500/40 bg-slate-950 p-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  🤖 App Nativa Android (.APK Auto-Aggiornante)
                </div>
                <h3 className="text-sm font-bold text-white">
                  APK firmato con Auto-Update integrato
                </h3>
                <p className="leading-relaxed text-slate-400">
                  Si aggiorna da solo ad ogni nuova release su GitHub mantenendo preferiti e dati, e
                  compare nel menu <strong>Condividi</strong> nativo di Android.
                </p>
              </div>

              <div className="mt-4">
                <a
                  href={latestRelease?.apkUrl || DIRECT_LATEST_APK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
                >
                  <Download className="h-4 w-4" />
                  Scarica APK Puglia Radar {latestRelease ? `(v${latestRelease.versionName})` : ''}
                </a>
              </div>
            </div>

            {/* Option 2: Instant PWA */}
            <div className="flex flex-col justify-between rounded-2xl border border-amber-500/40 bg-slate-950 p-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  🍏📱 Web App Fullscreen (iPhone & Android)
                </div>
                <h3 className="text-sm font-bold text-white">
                  Installazione PWA con Notifiche Push
                </h3>
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 text-[11px] text-slate-300">
                  <div className="font-bold text-amber-300">Su iPhone (Safari):</div>
                  <p className="mt-0.5 text-slate-400">
                    Tocca <strong>Condividi</strong> (<Share2 className="inline h-3 w-3" />) →{' '}
                    <strong>Aggiungi alla schermata Home</strong>, poi aprila dalla Home e premi{' '}
                    <em>Attiva Notifiche Push</em> qui sopra.
                  </p>
                </div>
              </div>

              <div className="mt-4">
                {installPrompt ? (
                  <button
                    onClick={onTriggerPwaInstall}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-400"
                  >
                    <Sparkles className="h-4 w-4" />
                    Installa PWA Ora (1-Tap)
                  </button>
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-center text-[11px] text-slate-400">
                    {isStandalone
                      ? '✓ Già aperta in modalità App Fullscreen'
                      : 'Da Chrome Android: menu ⋮ → Installa app'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
