import React, { useState } from 'react';
import { newMonitorKey } from '../utils/radarCloud';

interface Props {
  isOwner: boolean;
  hasMonitorKey: boolean;
  onCreated: () => void;
}

const SECRETS_URL = 'https://github.com/vincenzodercole11/puglia-home-radar/settings/secrets/actions/new';

export const MonitorKeyPanel: React.FC<Props> = ({ isOwner, hasMonitorKey, onCreated }) => {
  const [key, setKey] = useState('');
  const [msg, setMsg] = useState('');

  const create = async () => {
    if (
      hasMonitorKey &&
      !window.confirm('La chiave attuale smetterà di funzionare finché non aggiorni il secret su GitHub. Continuare?')
    ) {
      return;
    }
    const res = await newMonitorKey();
    if (!res.key) {
      setMsg(`Errore: ${res.error}`);
      return;
    }
    setKey(res.key);
    setMsg('');
    onCreated();
  };

  const copy = () =>
    navigator.clipboard.writeText(key).then(
      () => setMsg('Copiata.'),
      () => setMsg('Copia non riuscita: tieni premuto sulla chiave per selezionarla.')
    );

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-4">
      <h3 className="text-sm font-bold text-white">2. Chiave del monitor</h3>
      <p className="text-[11px] leading-relaxed text-slate-400">
        Il monitor gira su GitHub anche a telefono spento. Con questa chiave legge e salva gli annunci nel tuo
        archivio privato, e non può accedere ad altro.
      </p>
      {!isOwner ? (
        <p className="text-[11px] text-amber-200">Accedi con l'account del proprietario per creare la chiave.</p>
      ) : key ? (
        <div className="space-y-2">
          <code className="block select-all break-all rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-[11px] text-emerald-300">
            {key}
          </code>
          <button
            type="button"
            onClick={copy}
            className="w-full rounded-xl bg-emerald-500 py-2 font-bold text-slate-950 hover:bg-emerald-400"
          >
            Copia chiave
          </button>
          <p className="text-[11px] leading-relaxed text-slate-300">
            Si vede solo adesso. Incollala in un{' '}
            <a href={SECRETS_URL} target="_blank" rel="noreferrer" className="font-semibold text-sky-300 underline">
              nuovo secret su GitHub
            </a>{' '}
            di nome <code className="select-all text-amber-300">RADAR_MONITOR_KEY</code>.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={create}
          className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 font-bold text-emerald-200 hover:bg-emerald-500/25"
        >
          {hasMonitorKey ? 'Sostituisci chiave' : 'Crea chiave'}
        </button>
      )}
      {msg && <p className="text-[11px] text-slate-300">{msg}</p>}
    </div>
  );
};
