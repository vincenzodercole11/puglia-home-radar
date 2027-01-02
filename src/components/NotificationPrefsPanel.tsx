import React from 'react';
import { PROPERTY_CATEGORIES } from '../data/taxonomy';
import { NotificationPrefs, PropertyCategory, SavedAlertRule } from '../types';

interface Props {
  prefs: NotificationPrefs;
  rules: SavedAlertRule[];
  isCloudActive: boolean;
  onChange: (next: NotificationPrefs) => void;
  onToggleRule: (id: string) => void;
}

const TYPES: { key: 'drops' | 'newListings' | 'reminders' | 'digest'; label: string; desc: string }[] = [
  { key: 'drops', label: '📉 Ribassi di prezzo', desc: 'In tutta la Puglia' },
  { key: 'newListings', label: '🆕 Nuovi annunci', desc: 'Solo nelle zone attive qui sotto' },
  { key: 'reminders', label: '⏰ Reminder', desc: 'Visite, chiamate e scadenze' },
  { key: 'digest', label: '📊 Digest riepilogativo', desc: 'Le migliori occasioni del momento' },
];

const Switch: React.FC<{
  label: string;
  desc?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}> = ({ label, desc, checked, disabled, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onToggle}
    className="flex w-full items-center justify-between gap-3 py-2 text-left disabled:opacity-40"
  >
    <span className="min-w-0">
      <span className="block font-semibold text-slate-100">{label}</span>
      {desc && <span className="block text-[11px] text-slate-400">{desc}</span>}
    </span>
    <span
      className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${
        checked ? 'justify-end bg-emerald-500' : 'justify-start bg-slate-700'
      }`}
    >
      <span className="h-5 w-5 rounded-full bg-white" />
    </span>
  </button>
);

export const NotificationPrefsPanel: React.FC<Props> = ({
  prefs,
  rules,
  isCloudActive,
  onChange,
  onToggleRule,
}) => {
  const off = !prefs.enabled;
  const toggleCategory = (cat: PropertyCategory) =>
    onChange({
      ...prefs,
      categories: prefs.categories.includes(cat)
        ? prefs.categories.filter((c) => c !== cat)
        : [...prefs.categories, cat],
    });

  return (
    <div className="space-y-3 rounded-2xl border border-slate-700 bg-slate-950 p-4">
      <Switch
        label="Notifiche attive"
        desc={off ? 'Non ricevi nessuna notifica push' : 'Scegli sotto quali ricevere'}
        checked={prefs.enabled}
        onToggle={() => onChange({ ...prefs, enabled: !prefs.enabled })}
      />

      {!isCloudActive && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          Queste scelte valgono solo ad app aperta. Accedi con il tuo account Cloud perché valgano anche
          ad app chiusa.
        </p>
      )}

      <div className="divide-y divide-slate-800 border-t border-slate-800">
        {TYPES.map((t) => (
          <Switch
            key={t.key}
            label={t.label}
            desc={t.desc}
            disabled={off}
            checked={prefs[t.key]}
            onToggle={() => onChange({ ...prefs, [t.key]: !prefs[t.key] })}
          />
        ))}
      </div>

      <label className="flex items-center justify-between gap-3 border-t border-slate-800 pt-3">
        <span className="font-semibold text-slate-100">Ribasso minimo</span>
        <select
          value={prefs.minDropPct}
          disabled={off || !prefs.drops}
          onChange={(e) => onChange({ ...prefs, minDropPct: Number(e.target.value) })}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white disabled:opacity-40"
        >
          <option value={0}>Tutti</option>
          {[3, 5, 10, 15, 20].map((n) => (
            <option key={n} value={n}>
              Almeno {n}%
            </option>
          ))}
        </select>
      </label>

      <fieldset disabled={off} className="space-y-2 border-t border-slate-800 pt-3 disabled:opacity-40">
        <legend className="sr-only">Tipi di immobile</legend>
        <div className="font-semibold text-slate-100">
          Tipi di immobile{' '}
          <span className="font-normal text-slate-400">
            {prefs.categories.length === 0 ? '(tutti)' : `(${prefs.categories.length} scelti)`}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(PROPERTY_CATEGORIES) as PropertyCategory[]).map((cat) => {
            const active = prefs.categories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCategory(cat)}
                className={`rounded-xl border px-2.5 py-1.5 font-semibold ${
                  active
                    ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {PROPERTY_CATEGORIES[cat].icon} {PROPERTY_CATEGORIES[cat].label.split(' / ')[0]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="border-t border-slate-800 pt-3">
        <div className="font-semibold text-slate-100">Zone per i nuovi annunci</div>
        <p className="text-[11px] text-slate-400">
          {rules.some((r) => r.active)
            ? 'Per aggiungerne una, imposta i filtri e tocca "Salva Filtro come Alert Telegram".'
            : 'Nessuna zona attiva: ricevi i nuovi annunci di tutta la Puglia. Per non riceverli, spegni "Nuovi annunci".'}
        </p>
        <div className="divide-y divide-slate-800">
          {rules.map((r) => (
            <Switch
              key={r.id}
              label={r.name}
              disabled={off || !prefs.newListings}
              checked={r.active}
              onToggle={() => onToggleRule(r.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
