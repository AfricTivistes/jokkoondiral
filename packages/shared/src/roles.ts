// =============================================================
// Rôles et permissions des comptes du dashboard (outil S1, ADR-0014)
// =============================================================
// Source unique : le serveur (apps/webhooks/src/admin) refuse ce que la matrice
// n'autorise pas, le dashboard masque ce que le rôle ne permet pas.
// Un observateur n'est pas un compte : c'est un téléphone activé (ADR-0011).
// =============================================================

/** admin = super admin : un seul actif à la fois, transférable. */
export const ROLES = ['admin', 'coordinateur', 'moderateur', 'lecteur'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS_CONNUES = [
  'comptes.gerer',
  'observateurs.lire',
  'observateurs.gerer',
  'signalements.lire',
  'signalements.decider',
  'journal.lire',
] as const;
export type Permission = (typeof PERMISSIONS_CONNUES)[number];

export const PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: PERMISSIONS_CONNUES,
  coordinateur: ['observateurs.lire', 'observateurs.gerer', 'signalements.lire', 'signalements.decider', 'journal.lire'],
  // Ni modérateur ni lecteur ne voient le registre des observateurs (bureaux, téléphones) : risque d'intimidation.
  moderateur: ['signalements.lire', 'signalements.decider'],
  lecteur: ['signalements.lire'],
};

export const estRole = (v: unknown): v is Role => typeof v === 'string' && (ROLES as readonly string[]).includes(v);

export const peut = (role: Role | null | undefined, permission: Permission): boolean =>
  Boolean(role && PERMISSIONS[role]?.includes(permission));

export const LIBELLES_ROLES: Record<Role, { nom: string; description: string }> = {
  admin: { nom: 'Super admin', description: 'Gère les comptes de l\'équipe et a tous les droits. Un seul à la fois, transférable.' },
  coordinateur: { nom: 'Coordinateur', description: 'Enrôle et gère les observateurs, vérifie les signalements.' },
  moderateur: { nom: 'Modérateur', description: 'Vérifie ou rejette les signalements. Ne voit pas le registre des observateurs.' },
  lecteur: { nom: 'Lecteur', description: 'Consulte les signalements, sans rien modifier.' },
};
