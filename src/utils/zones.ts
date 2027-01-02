import { MAP_PRESETS } from '../data/taxonomy';
import { MacroAreaId } from '../types';

export const ZONES = MAP_PRESETS.filter(
  (p): p is (typeof MAP_PRESETS)[number] & { id: MacroAreaId } => p.id !== 'all'
);

/** Aggiunge o toglie una zona; selezionarle tutte equivale a nessun filtro. */
export function toggleZone(selected: MacroAreaId[], zone: MacroAreaId): MacroAreaId[] {
  const next = selected.includes(zone) ? selected.filter((z) => z !== zone) : [...selected, zone];
  return next.length === ZONES.length ? [] : ZONES.map((z) => z.id).filter((id) => next.includes(id));
}

export function zonesLabel(selected: MacroAreaId[]): string {
  if (selected.length === 0) return 'Tutta la Puglia';
  return ZONES.filter((z) => selected.includes(z.id))
    .map((z) => z.shortLabel)
    .join(' + ');
}
