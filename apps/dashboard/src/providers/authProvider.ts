// Connexion des comptes de la coordination (outil S1) : l'API pose un cookie de session httpOnly.
// Le navigateur ne voit ni ne stocke aucun jeton.

import type { AuthProvider, HttpError } from '@refinedev/core';
import { appeler } from '../lib/api';

export interface Identite {
  email: string;
  role: 'admin' | 'coordinateur';
}

export const authProvider: AuthProvider = {
  login: async ({ email, mot_de_passe }: { email: string; mot_de_passe: string }) => {
    try {
      await appeler('/connexion', { body: { email, mot_de_passe } });
      return { success: true };
    } catch (e) {
      return { success: false, error: { name: 'Connexion refusée', message: (e as HttpError).message } };
    }
  },

  logout: async () => {
    await appeler('/deconnexion', { body: {} }).catch(() => {});
    return { success: true, redirectTo: '/connexion' };
  },

  check: async () => {
    try {
      await appeler('/moi');
      return { authenticated: true };
    } catch {
      return { authenticated: false, redirectTo: '/connexion', logout: true };
    }
  },

  getIdentity: async () => appeler<Identite>('/moi').catch(() => null),

  onError: async (error: HttpError) => {
    if (error?.statusCode === 401) return { logout: true, redirectTo: '/connexion', error };
    return { error };
  },
};
