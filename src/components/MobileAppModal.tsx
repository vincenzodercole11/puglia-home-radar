import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Copy,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  enableAndSubscribePwaPush,
  getPwaNotificationStatus,
  sendLocalPwaNotification,
} from '../utils/pwaPush';

import { NotificationPrefs, SavedAlertRule } from '../types';
import { NotificationPrefsPanel } from './NotificationPrefsPanel';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface MobileAppModalProps {
  isOpen: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  notificationPrefs: NotificationPrefs;
  alertRules: SavedAlertRule[];
  isCloudActive: boolean;
  onChangeNotificationPrefs: (next: NotificationPrefs) => void;
  onToggleAlertRule: (id: string) => void;
  lastHourlySyncLabel: string;
  onClose: () => void;
  onTriggerPwaInstall: () => Promise<void>;
}

export const MobileAppModal: React.FC<MobileAppModalProps> = ({
  isOpen,
  installPrompt,
  isStandalone,
  notificationPrefs,
  alertRules,
  isCloudActive,
  onChangeNotificationPrefs,
  onToggleAlertRule,
  lastHourlySyncLabel,
  onClose,
  onTriggerPwaInstall,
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

  const handleEnablePush = async () => {
    setPushMsg(null);
    const res = await enableAndSubscribePwaPush();
    setPushPerm(res.permission);
    if (res.ok) {
      if (res.subscriptionJson) setPushSubJson(res.subscriptionJson);
      // Un nuovo oggetto fa ripartire il salvataggio cloud, che include il dispositivo appena registrato
      onChangeNotificationPrefs({ ...notificationPrefs, enabled: true });
      setPushMsg('✅ Notifiche Push attivate sul dispositivo! Ti abbiamo inviato una notifica di prova.');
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
    <div className="app-modal safe-app-shell fixed inset-0 z-[1350] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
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
                Notifiche e app
              </h2>
              <p className="text-xs text-slate-400">
                Ultima lettura dei portali: {lastHourlySyncLabel}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="rounded-lg p-2.5 text-slate-300 hover:bg-slate-800 hover:text-white lg:p-1.5"
          >
            <X className="h-6 w-6 lg:h-5 lg:w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* PWA Push Notifications Card */}
          <div className="space-y-2.5 rounded-2xl border border-amber-500/40 bg-slate-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">
                  Notifiche su questo telefono
                </h3>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  pushPerm === 'granted'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {pushPerm === 'granted' ? '✓ Attive' : 'Da attivare'}
              </span>
            </div>

            {pushPerm !== 'granted' && (
              <p className="leading-relaxed text-slate-300">
                {pushPerm === 'denied'
                  ? 'Le notifiche sono bloccate: riattivale dalle impostazioni del telefono, alla voce Puglia Radar o Chrome.'
                  : 'Il telefono non ha ancora il permesso di mostrarle: finché non le attivi non arriva nulla.'}
              </p>
            )}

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
                {pushPerm === 'granted' ? 'Registra di nuovo' : 'Attiva notifiche'}
              </button>

              {pushPerm === 'granted' && (
                <button
                  onClick={handleTestPush}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-bold text-slate-200 hover:bg-slate-800"
                >
                  Prova
                </button>
              )}

            </div>
            {pushSubJson && (
              <details className="text-slate-400">
                <summary className="cursor-pointer py-1">Dettagli tecnici</summary>
                <p className="my-2">
                  Il monitor scrive a questo telefono usando il secret GitHub{' '}
                  <code className="text-amber-300">WEB_PUSH_SUBSCRIPTIONS</code>.
                </p>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(`[${pushSubJson}]`);
                    setCopiedSub(true);
                    setTimeout(() => setCopiedSub(false), 3000);
                  }}
                  className="flex items-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 font-semibold text-sky-200 hover:bg-sky-500/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedSub ? 'Copiato!' : 'Copia token del telefono'}
                </button>
              </details>
            )}
          </div>

          <NotificationPrefsPanel
            prefs={notificationPrefs}
            rules={alertRules}
            isCloudActive={isCloudActive}
            onChange={onChangeNotificationPrefs}
            onToggleRule={onToggleAlertRule}
          />

          {/* PWA Fullscreen Installation */}
          <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-slate-950 p-4">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                Installa l’app
              </div>
              {isStandalone && (
                <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Installata
                </span>
              )}
            </div>

            <p className="leading-relaxed text-slate-400">
              La PWA si aggiorna da sola all’istante ad ogni miglioramento, senza mai dover
              scaricare o reinstallare file APK.
            </p>

            {installPrompt ? (
              <button
                onClick={onTriggerPwaInstall}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-400"
              >
                <Sparkles className="h-4 w-4" />
                Installa Puglia Radar
              </button>
            ) : !isStandalone ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5 text-[11px] text-slate-300">
                  <strong className="text-emerald-300">Su Android (Chrome):</strong>
                  <p className="mt-0.5 text-slate-400">
                    Tocca il menu <strong>⋮</strong> in alto a destra → <strong>Installa app</strong>.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5 text-[11px] text-slate-300">
                  <strong className="text-amber-300">Su iPhone (Safari):</strong>
                  <p className="mt-0.5 text-slate-400">
                    Tocca <strong>Condividi</strong> (<Share2 className="inline h-3 w-3" />) →{' '}
                    <strong>Aggiungi alla schermata Home</strong>.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
