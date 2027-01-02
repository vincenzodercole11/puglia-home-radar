import React from 'react';
import {
  BarChart3,
  Bell,
  CalendarClock,
  ChevronRight,
  Filter,
  KeyRound,
  List,
  Map as MapIcon,
  Menu,
  Plus,
  RefreshCw,
  Send,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';

interface NavProps {
  view: 'map' | 'list';
  menuOpen: boolean;
  activeFilters: number;
  needsAttention: boolean;
  onMap: () => void;
  onList: () => void;
  onFilters: () => void;
  onNotifications: () => void;
  onMenu: () => void;
}

export const MobileNav: React.FC<NavProps> = (p) => {
  const items = [
    { label: 'Mappa', icon: MapIcon, active: !p.menuOpen && p.view === 'map', onClick: p.onMap },
    { label: 'Lista', icon: List, active: !p.menuOpen && p.view === 'list', onClick: p.onList },
    { label: 'Filtri', icon: Filter, active: false, onClick: p.onFilters, badge: p.activeFilters || undefined },
    { label: 'Notifiche', icon: Bell, active: false, onClick: p.onNotifications },
    { label: 'Menu', icon: Menu, active: p.menuOpen, onClick: p.onMenu, badge: p.needsAttention ? '!' : undefined },
  ];
  return (
    <nav
      aria-label="Navigazione principale"
      className="grid shrink-0 grid-cols-5 border-t border-slate-800 bg-slate-950 lg:hidden"
    >
      {items.map(({ label, icon: Icon, active, onClick, badge }) => (
        <button
          key={label}
          onClick={onClick}
          aria-current={active ? 'page' : undefined}
          className={`flex min-h-[60px] flex-col items-center justify-center gap-1 ${
            active ? 'text-amber-400' : 'text-slate-300'
          }`}
        >
          <span className="relative">
            <Icon className="h-6 w-6" />
            {badge !== undefined && (
              <span className="absolute -right-3 -top-1.5 min-w-5 rounded-full bg-amber-500 px-1 text-center text-[12px] font-bold leading-5 text-slate-950">
                {badge}
              </span>
            )}
          </span>
          <span className="text-[12px] font-semibold">{label}</span>
        </button>
      ))}
    </nav>
  );
};

interface MenuProps {
  accountLabel: string;
  isCloud: boolean;
  lastSync: string;
  pendingReminders: number;
  rulesCount: number;
  showKey: boolean;
  keyMissing: boolean;
  onClose: () => void;
  onAccount: () => void;
  onAdd: () => void;
  onReminders: () => void;
  onRules: () => void;
  onAnalytics: () => void;
  onTelegram: () => void;
  onRefresh: () => void;
}

export const MobileMenu: React.FC<MenuProps> = (p) => {
  const rows = [
    { label: 'Account', desc: p.isCloud ? `${p.accountLabel} · collegato` : 'Accedi o cambia profilo', icon: UserCheck, onClick: p.onAccount },
    { label: 'Aggiungi immobile', desc: 'Inserisci un annuncio a mano o da un portale', icon: Plus, onClick: p.onAdd },
    { label: 'Reminder', desc: p.pendingReminders ? `${p.pendingReminders} in agenda` : 'Visite, chiamate e scadenze', icon: CalendarClock, onClick: p.onReminders },
    { label: 'Regole di alert', desc: `${p.rulesCount} salvate`, icon: SlidersHorizontal, onClick: p.onRules },
    { label: 'Analisi di mercato', desc: 'Prezzi per zona, classifiche ed esportazione', icon: BarChart3, onClick: p.onAnalytics },
    p.showKey
      ? { label: 'Telegram e chiave del monitor', desc: p.keyMissing ? 'Da completare: crea la chiave' : 'Configurati da qui', icon: KeyRound, onClick: p.onTelegram, alert: p.keyMissing }
      : { label: 'Telegram', desc: 'Collega il tuo bot', icon: Send, onClick: p.onTelegram },
    { label: 'Aggiorna annunci', desc: `Ultima lettura: ${p.lastSync}`, icon: RefreshCw, onClick: p.onRefresh },
  ];
  return (
    <div className="app-modal fixed inset-0 z-[1190] flex flex-col bg-slate-950 lg:hidden" role="dialog" aria-label="Menu">
      <div className="safe-app-shell flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="text-lg font-bold text-white">Menu</h2>
          <button onClick={p.onClose} aria-label="Chiudi menu" className="rounded-xl p-2.5 text-slate-300">
            <X className="h-6 w-6" />
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto px-2 pb-4">
          {rows.map(({ label, desc, icon: Icon, onClick, ...rest }) => (
            <li key={label}>
              <button
                onClick={() => {
                  p.onClose();
                  onClick();
                }}
                className="flex min-h-[64px] w-full items-center gap-4 rounded-xl px-3 py-2.5 text-left active:bg-slate-900"
              >
                <Icon className={`h-6 w-6 shrink-0 ${'alert' in rest && rest.alert ? 'text-amber-400' : 'text-slate-300'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-white">{label}</span>
                  <span className={`block text-sm ${'alert' in rest && rest.alert ? 'text-amber-300' : 'text-slate-400'}`}>
                    {desc}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-slate-600" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
