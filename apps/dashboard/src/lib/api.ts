// Accès à l'API d'administration (apps/webhooks, /api/admin), sur la même origine.
// Session par cookie httpOnly posé par le serveur : aucun jeton n'est manipulé ici.

import type { HttpError } from '@refinedev/core';

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) || '/webhooks/api/admin';

const MESSAGES: Record<string, string> = {
  identifiants: 'E-mail ou mot de passe incorrect.',
  trop_d_essais: 'Trop d\'essais. Réessayez dans 15 minutes.',
  session: 'Session expirée, reconnectez-vous.',
  observateur_inconnu: 'Observateur introuvable.',
  observateur_desactive: 'Observateur désactivé : réactivez-le d\'abord.',
  observateur_expire: 'Accès expiré : réactivez-le avec une nouvelle date de fin.',
  appareil_inconnu_ou_revoque: 'Téléphone inconnu ou déjà révoqué.',
  registre_non_gere: 'La gestion des observateurs demande le registre PostgreSQL.',
  admin_sans_postgres: 'Le serveur n\'a pas de base PostgreSQL : dashboard indisponible.',
  expire_le: 'Date de fin invalide.',
  signalement_inconnu: 'Signalement introuvable.',
  motif_obligatoire: 'Indiquez le motif du rejet.',
  statut: 'Décision inconnue.',
  interdit: 'Votre rôle ne permet pas cette action.',
  changer_mdp: 'Changez d\'abord votre mot de passe temporaire (Mon compte).',
  admin_existe: 'Il existe déjà un super admin.',
  email_existe: 'Un compte existe déjà avec cette adresse.',
  email: 'Adresse e-mail invalide.',
  role: 'Rôle invalide.',
  compte_inconnu: 'Compte introuvable.',
  compte_admin: 'Action impossible sur le super admin : transférer d\'abord ce rôle.',
  soi_meme: 'Action impossible sur votre propre compte.',
  mot_de_passe_court: 'Mot de passe trop court (12 caractères au moins).',
  mot_de_passe_identique: 'Choisissez un mot de passe différent de l\'actuel.',
};

export async function appeler<T = Record<string, unknown>>(chemin: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const methode = init.method ?? (init.body !== undefined ? 'POST' : 'GET');
  let r: Response;
  try {
    r = await fetch(`${API_URL}${chemin}`, {
      method: methode,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        // Exigé par le serveur pour toute écriture (protection contre les requêtes intersites).
        'X-Requested-With': 'jokkoondiral',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw { message: 'Serveur injoignable. Vérifiez la connexion.', statusCode: 0 } satisfies HttpError;
  }
  const corps = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    const code = String(corps.erreur ?? '');
    throw { message: MESSAGES[code] ?? String(corps.detail ?? `Erreur ${r.status}`), statusCode: r.status, erreur: code } satisfies HttpError;
  }
  return corps as T;
}
