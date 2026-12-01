import type { ReactNode } from 'react';

export function Badge({ ton, children }: { ton: 'ok' | 'alerte' | 'neutre' | 'danger'; children: ReactNode }) {
  return <span className={`badge badge-${ton}`}>{children}</span>;
}

/** Statut d'un observateur, calculé comme côté serveur. */
export function StatutObservateur({ actif, expire_le }: { actif: boolean; expire_le: string | null }) {
  if (!actif) return <Badge ton="danger">Désactivé</Badge>;
  if (expire_le && Date.parse(expire_le) <= Date.now()) return <Badge ton="neutre">Expiré</Badge>;
  return <Badge ton="ok">Actif</Badge>;
}

const TONS_SIGNALEMENT: Record<string, 'ok' | 'danger' | 'alerte'> = { verified: 'ok', rejected: 'danger', pending: 'alerte' };
const LIBELLES_SIGNALEMENT: Record<string, string> = { pending: 'À vérifier', verified: 'Vérifié', rejected: 'Rejeté' };

export function StatutSignalement({ statut }: { statut?: string | null }) {
  const s = statut || 'pending';
  return <Badge ton={TONS_SIGNALEMENT[s] ?? 'neutre'}>{LIBELLES_SIGNALEMENT[s] ?? s}</Badge>;
}

export function Gravite({ v, libelle }: { v?: string | null; libelle: string }) {
  return <Badge ton={v === 'critique' ? 'danger' : v === 'moyenne' ? 'alerte' : 'neutre'}>{libelle}</Badge>;
}

export function Pagination({ page, pages, total, aller }: { page: number; pages: number; total?: number; aller: (p: number) => void }) {
  if (!total) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <button className="btn btn-discret" disabled={page <= 1} onClick={() => aller(page - 1)}>← Précédent</button>
      <span>Page {page} / {Math.max(pages, 1)} · {total} au total</span>
      <button className="btn btn-discret" disabled={page >= pages} onClick={() => aller(page + 1)}>Suivant →</button>
    </nav>
  );
}

export function Etat({ chargement, erreur, vide }: { chargement?: boolean; erreur?: { message?: string } | null; vide?: string | false }) {
  if (chargement) return <p className="etat">Chargement…</p>;
  if (erreur) return <p className="etat etat-erreur" role="alert">{erreur.message || 'Erreur'}</p>;
  if (vide) return <p className="etat">{vide}</p>;
  return null;
}

export function Titre({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <header className="titre-page">
      <h1>{children}</h1>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}
