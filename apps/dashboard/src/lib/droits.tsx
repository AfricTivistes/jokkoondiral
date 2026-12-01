// Droits du compte connecté, pour afficher ou masquer menus, boutons et pages.
// Le serveur refuse de toute façon ce que le rôle ne permet pas (403) : ceci n'est que l'affichage.

import { useGetIdentity } from '@refinedev/core';
import { LIBELLES_ROLES, peut, type Permission } from '@jokkoondiral/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Identite } from '../providers/authProvider';

export function useDroits() {
  const { data: identite, isLoading } = useGetIdentity<Identite>();
  return {
    identite: identite ?? null,
    chargement: isLoading,
    peut: (p: Permission) => peut(identite?.role, p),
    libelleRole: identite ? LIBELLES_ROLES[identite.role]?.nom ?? identite.role : '',
  };
}

/** Page réservée : message clair plutôt qu'une erreur 403 brute. */
export function Exige({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { identite, peut: a, chargement } = useDroits();
  if (chargement || !identite) return <p className="etat">Chargement…</p>;
  if (!a(permission)) {
    return (
      <section className="carte">
        <h2>Accès réservé</h2>
        <p>Votre rôle ({LIBELLES_ROLES[identite.role]?.nom}) ne donne pas accès à cette page.</p>
        <p><Link to="/">← Retour à l'accueil</Link></p>
      </section>
    );
  }
  return <>{children}</>;
}
