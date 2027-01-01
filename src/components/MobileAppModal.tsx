import React from 'react';
import { CheckCircle2, Download, Share2, Smartphone, Sparkles, X } from 'lucide-react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface MobileAppModalProps {
  isOpen: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  onClose: () => void;
  onTriggerPwaInstall: () => Promise<void>;
}

const APK_RELEASE_URL =
  'https://github.com/vincenzodercole11/puglia-home-radar/releases/latest/download/puglia-radar.apk';

export const MobileAppModal: React.FC<MobileAppModalProps> = ({
  isOpen,
  installPrompt,
  isStandalone,
  onClose,
  onTriggerPwaInstall,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1350] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                App Android & iPhone · Puglia Radar
              </h2>
              <p className="text-xs text-slate-400">
                Installa come Web App Fullscreen (Android/iOS) oppure scarica l’APK Nativo Android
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
          {isStandalone && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Stai già usando <strong>Puglia Radar</strong> in modalità App Fullscreen!
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Option 1: Native Android APK from GitHub Releases */}
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-500/40 bg-slate-950 p-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  🤖 App Nativa Android (.APK)
                </div>
                <h3 className="text-sm font-bold text-white">
                  Pacchetto APK compilato da GitHub
                </h3>
                <p className="leading-relaxed text-slate-400">
                  Generato automaticamente con <strong>Capacitor</strong> tramite GitHub Actions.
                  Si sincronizza in tempo reale coi 236+ annunci live e compare nel menu nativo{' '}
                  <strong>Condividi</strong> di Android (condividi un annuncio da Immobiliare.it o
                  Idealista direttamente dentro Puglia Radar!).
                </p>
              </div>

              <div className="mt-4 space-y-2">
                <a
                  href={APK_RELEASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
                >
                  <Download className="h-4 w-4" />
                  Scarica APK Android (Latest)
                </a>
                <p className="text-[10px] text-slate-500">
                  Nota: all’apertura del file su Android conferma &ldquo;Installa comunque&rdquo; (pacchetto firmato da GitHub CI senza Play Store).
                </p>
              </div>
            </div>

            {/* Option 2: Instant PWA (Android + iPhone) */}
            <div className="flex flex-col justify-between rounded-2xl border border-amber-500/40 bg-slate-950 p-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  🍏📱 Web App Fullscreen (iPhone & Android)
                </div>
                <h3 className="text-sm font-bold text-white">
                  Installazione istantanea senza file APK
                </h3>
                <p className="leading-relaxed text-slate-400">
                  Aggiunge l’icona sulla schermata Home a tutto schermo (senza barra del browser) e
                  si aggiorna da sola ad ogni deploy su GitHub.
                </p>

                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-[11px] text-slate-300">
                  <div className="font-bold text-amber-300">Su iPhone / iPad (Safari):</div>
                  <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-slate-400">
                    <li>
                      Tocca l’icona <strong>Condividi</strong> (<Share2 className="inline h-3 w-3" />) in basso in Safari.
                    </li>
                    <li>
                      Scorri e tocca <strong>Aggiungi alla schermata Home</strong>.
                    </li>
                  </ol>
                </div>
              </div>

              <div className="mt-4">
                {installPrompt ? (
                  <button
                    onClick={onTriggerPwaInstall}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-400"
                  >
                    <Sparkles className="h-4 w-4" />
                    Installa App Ora (1-Tap)
                  </button>
                ) : (
                  <div className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-center text-[11px] text-slate-400">
                    Su Chrome Android puoi anche aprire il menu <strong>⋮ → Aggiungi a schermata Home / Installa app</strong>.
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
