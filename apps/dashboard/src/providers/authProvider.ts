// Connexion des comptes de la coordination (outil S1) : l'API pose un cookie de session httpOnly.
// Le navigateur ne voit ni ne stocke aucun jeton. Rôles et droits : packages/shared/src/roles.ts.

import type { AccessControlProvider, AuthProvider, HttpError } from '@refinedev/core';
import { peut, type Permission, type Role } from '@jokkoondiral/shared';
import { appeler } from '../lib/api';

export interface Identite {
  email: string;
  role: Role;
  permissions: Permission[];
  /** Mot de passe temporaire : la page « Mon compte » est imposée. */
  doit_changer_mdp: boolean;
}

// Identité mise en cache le temps d'une session (vidée à la connexion et à la déconnexion).
let identite: Promise<Identite | null> | null = null;
export const moi = (): Promise<Identite | null> => (identite ??= appeler<Identite>('/moi').catch(() => null));
export const oublierIdentite = () => {
  identite = null;
};

export const authProvider: AuthProvider = {
  login: async ({ email, mot_de_passe }: { email: string; mot_de_passe: string }) => {
    oublierIdentite();
    try {
      await appeler('/connexion', { body: { email, mot_de_passe } });
      return { success: true };
    } catch (e) {
      return { success: false, error: { name: 'Connexion refusée', message: (e as HttpError).message } };
    }
  },

  logout: async () => {
    await appeler('/deconnexion', { body: {} }).catch(() => {});
    oublierIdentite();
    return { success: true, redirectTo: '/connexion' };
  },

  check: async () => {
    oublierIdentite();
    return (await moi()) ? { authenticated: true } : { authenticated: false, redirectTo: '/connexion', logout: true };
  },

  getIdentity: async () => moi(),

  getPermissions: async () => (await moi())?.permissions ?? [],

  onError: async (error: HttpError) => {
    if (error?.statusCode === 401) {
      oublierIdentite();
      return { logout: true, redirectTo: '/connexion', error };
    }
    return { error };
  },
};

/** Ressource Refine + action → permission de la matrice partagée. */
const PERMISSION_DE: Record<string, Partial<Record<string, Permission>> & { defaut: Permission }> = {
  observateurs: { defaut: 'observateurs.lire', create: 'observateurs.gerer', edit: 'observateurs.gerer', gerer: 'observateurs.gerer' },
  signalements: { defaut: 'signalements.lire', decider: 'signalements.decider' },
  comptes: { defaut: 'comptes.gerer' },
  journal: { defaut: 'journal.lire' },
};

export const accessControlProvider: AccessControlProvider = {
  can: async ({ resource, action }) => {
    const regle = resource ? PERMISSION_DE[resource] : undefined;
    if (!regle) return { can: true };
    const c = await moi();
    const ok = peut(c?.role, regle[action] ?? regle.defaut);
    return ok ? { can: true } : { can: false, reason: 'Votre rôle ne permet pas cette action.' };
  },
};
