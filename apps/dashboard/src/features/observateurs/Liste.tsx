import { useTable } from '@refinedev/core';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Etat, Pagination, StatutObservateur, Titre } from '../../components/ui';
import { fDate, fDepuis } from '../../lib/format';

interface Ligne {
  code: string;
  bureau_vote: string | null;
  actif: boolean;
  expire_le: string | null;
  lien_en_attente: boolean;
  telephones_actifs: number;
  dernier_envoi: string | null;
}

export function ListeObservateurs() {
  const { tableQuery, result, filters, setFilters, currentPage, setCurrentPage, pageCount } = useTable<Ligne>({
    resource: 'observateurs',
    pagination: { pageSize: 20 },
    syncWithLocation: true,
  });
  const valeur = (champ: string) => {
    const f = filters.find((x) => 'field' in x && x.field === champ);
    return f ? String(f.value ?? '') : '';
  };
  const [recherche, setRecherche] = useState(valeur('q'));

  // Recherche appliquée après une courte pause de frappe.
  useEffect(() => {
    const t = setTimeout(() => {
      if (recherche !== valeur('q')) setFilters([{ field: 'q', operator: 'eq', value: recherche }], 'merge');
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recherche]);

  return (
    <>
      <Titre actions={<Link className="btn btn-principal" to="/observateurs/nouveau">+ Nouvel observateur</Link>}>Observateurs</Titre>

      <div className="filtres">
        <input type="search" placeholder="Pseudonyme ou bureau…" value={recherche} onChange={(e) => setRecherche(e.target.value)} aria-label="Rechercher" />
        <select value={valeur('statut')} onChange={(e) => setFilters([{ field: 'statut', operator: 'eq', value: e.target.value }], 'merge')} aria-label="Statut">
          <option value="">Tous les statuts</option>
          <option value="actif">Actifs</option>
          <option value="desactive">Désactivés</option>
          <option value="expire">Expirés</option>
        </select>
      </div>

      <Etat chargement={tableQuery.isLoading} erreur={tableQuery.error} vide={result.data.length === 0 && !tableQuery.isLoading && 'Aucun observateur.'} />
      {result.data.length > 0 && (
        <div className="tableau">
          <table>
            <thead>
              <tr>
                <th>Pseudonyme</th>
                <th>Bureau / lieu</th>
                <th>Statut</th>
                <th>Téléphones</th>
                <th>Dernier envoi</th>
                <th>Fin d'accès</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((o) => (
                <tr key={o.code}>
                  <td data-titre="Pseudonyme"><Link to={`/observateurs/${o.code}`}><code>{o.code}</code></Link></td>
                  <td data-titre="Bureau">{o.bureau_vote ?? '—'}</td>
                  <td data-titre="Statut"><StatutObservateur actif={o.actif} expire_le={o.expire_le} /></td>
                  <td data-titre="Téléphones">
                    {o.telephones_actifs}
                    {o.lien_en_attente && <span className="aide"> · lien en attente</span>}
                  </td>
                  <td data-titre="Dernier envoi">{fDepuis(o.dernier_envoi)}</td>
                  <td data-titre="Fin d'accès">{fDate(o.expire_le)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={currentPage} pages={pageCount} total={result.total} aller={setCurrentPage} />
    </>
  );
}
