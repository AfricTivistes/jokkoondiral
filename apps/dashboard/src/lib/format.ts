// Mise en forme (français) et libellés tirés du protocole de collecte : une seule source de vérité.

import protocole from '../../../../packages/protocole/protocoles/incident-electoral.json';

const dateHeure = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });
const relatif = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

export const fDateHeure = (iso?: string | null) => (iso ? dateHeure.format(new Date(iso)) : '—');
export const fDate = (iso?: string | null) => (iso ? date.format(new Date(iso)) : '—');

/** « il y a 5 min », « hier »… */
export function fDepuis(iso?: string | null): string {
  if (!iso) return 'jamais';
  const s = Math.round((Date.parse(iso) - Date.now()) / 1000);
  const a = Math.abs(s);
  if (a < 60) return relatif.format(s, 'second');
  if (a < 3600) return relatif.format(Math.round(s / 60), 'minute');
  if (a < 86400) return relatif.format(Math.round(s / 3600), 'hour');
  return relatif.format(Math.round(s / 86400), 'day');
}

type Choix = { v: string; label: { fr: string } };

function choixDe(id: string): Choix[] {
  let trouve: Choix[] = [];
  const parcourir = (x: unknown): void => {
    if (trouve.length || !x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(parcourir);
    const o = x as Record<string, unknown>;
    if (o.id === id && Array.isArray(o.options)) trouve = o.options as Choix[];
    else Object.values(o).forEach(parcourir);
  };
  parcourir(protocole);
  return trouve;
}

const listeDe = (id: string) => choixDe(id).map((c) => ({ valeur: c.v, libelle: c.label.fr }));
export const CATEGORIES = listeDe('categorie');
export const GRAVITES = listeDe('gravite');
export const SOURCES_INFORMATION = listeDe('source_information');
export const CONFIANCES = listeDe('confiance');
export const libelle = (liste: { valeur: string; libelle: string }[], v?: string | null) => (v ? liste.find((x) => x.valeur === v)?.libelle ?? v : '—');

export const STATUTS_SIGNALEMENT: Record<string, string> = { pending: 'À vérifier', verified: 'Vérifié', rejected: 'Rejeté' };

/** Fin de la journée choisie (heure locale) en ISO, pour une date saisie AAAA-MM-JJ. */
export const finDeJournee = (jour: string) => (jour ? new Date(`${jour}T23:59:59`).toISOString() : undefined);
