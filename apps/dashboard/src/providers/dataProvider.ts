// Fournisseur de données Refine branché sur l'API d'administration.
// Ressources : observateurs (liste, fiche, création), signalements (liste en lecture seule).
// Les actions (nouveau lien, désactiver, réactiver, révoquer) passent par `custom` (useCustomMutation),
// avec une adresse relative à l'API, ex. « /observateurs/OBS-XXXXXX/desactiver ».

import type { BaseRecord, CrudFilter, DataProvider } from '@refinedev/core';
import { API_URL, appeler } from '../lib/api';

/** Filtres Refine « champ = valeur » → paramètres de requête (q, statut, gravite…). */
function parametres(filtres: CrudFilter[] = []): URLSearchParams {
  const p = new URLSearchParams();
  for (const f of filtres) {
    if ('field' in f && f.value !== undefined && f.value !== null && f.value !== '') p.set(f.field, String(f.value));
  }
  return p;
}

const nonPrisEnCharge = (quoi: string) => () => Promise.reject({ message: `${quoi} : non disponible dans cette version`, statusCode: 405 });

export const dataProvider: DataProvider = {
  getApiUrl: () => API_URL,

  getList: async <T extends BaseRecord>({ resource, pagination, filters }: Parameters<DataProvider['getList']>[0]) => {
    const p = parametres(filters);
    p.set('page', String(pagination?.currentPage ?? 1));
    p.set('par_page', String(pagination?.pageSize ?? 20));
    const r = await appeler<{ data: T[]; total: number }>(`/${resource}?${p}`);
    return { data: r.data, total: r.total };
  },

  getOne: async <T extends BaseRecord>({ resource, id }: Parameters<DataProvider['getOne']>[0]) => {
    const r = await appeler<T>(`/${resource}/${encodeURIComponent(String(id))}`);
    return { data: { id, ...r } as T };
  },

  create: async <T extends BaseRecord, V>({ resource, variables }: { resource: string; variables: V }) => {
    const r = await appeler<T>(`/${resource}`, { body: variables ?? {} });
    return { data: r };
  },

  custom: async <T extends BaseRecord>({ url, method, payload, filters }: Parameters<NonNullable<DataProvider['custom']>>[0]) => {
    const p = parametres(filters).toString();
    const r = await appeler<T>(`${url}${p ? `?${p}` : ''}`, { method: method.toUpperCase(), body: method === 'get' ? undefined : (payload ?? {}) });
    return { data: r };
  },

  update: nonPrisEnCharge('Modification'),
  deleteOne: nonPrisEnCharge('Suppression'),
};
