import { useTable } from '@refinedev/core';
import { Link } from 'react-router';
import { Etat, Gravite, Pagination, StatutSignalement, Titre } from '../../components/ui';
import { useDroits } from '../../lib/droits';
import { CATEGORIES, fDateHeure, GRAVITES, libelle, STATUTS_SIGNALEMENT } from '../../lib/format';

interface Signalement {
  id: number;
  numero_suivi: string | null;
  recu_le: string | null;
  heure_declaree: string | null;
  categorie: string | null;
  gravite: string | null;
  statut: string | null;
  source: string | null;
  lieu: string | null;
  observateur: string | null;
  bureau_vote: string | null;
  photos: number;
}

export function ListeSignalements() {
  const { tableQuery, result, filters, setFilters, currentPage, setCurrentPage, pageCount } = useTable<Signalement>({
    resource: 'signalements',
    pagination: { pageSize: 20 },
    syncWithLocation: true,
    queryOptions: { refetchInterval: 30_000 },
  });
  const { peut } = useDroits();
  const valeur = (champ: string) => String((filters.find((x) => 'field' in x && x.field === champ)?.value as string) ?? '');
  const filtrer = (champ: string, v: string) => setFilters([{ field: champ, operator: 'eq', value: v }], 'merge');

  return (
    <>
      <Titre>Signalements</Titre>
      <p className="aide">Ouvrir un signalement pour le vérifier ou le rejeter. Rafraîchi toutes les 30 secondes.</p>

      <div className="filtres">
        <select value={valeur('gravite')} onChange={(e) => filtrer('gravite', e.target.value)} aria-label="Gravité">
          <option value="">Toutes gravités</option>
          {GRAVITES.map((g) => <option key={g.valeur} value={g.valeur}>{g.libelle}</option>)}
        </select>
        <select value={valeur('categorie')} onChange={(e) => filtrer('categorie', e.target.value)} aria-label="Catégorie">
          <option value="">Toutes catégories</option>
          {CATEGORIES.map((c) => <option key={c.valeur} value={c.valeur}>{c.libelle}</option>)}
        </select>
        <select value={valeur('status')} onChange={(e) => filtrer('status', e.target.value)} aria-label="Statut">
          <option value="">Tous statuts</option>
          {Object.entries(STATUTS_SIGNALEMENT).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <Etat chargement={tableQuery.isLoading} erreur={tableQuery.error} vide={result.data.length === 0 && !tableQuery.isLoading && 'Aucun signalement.'} />
      {result.data.length > 0 && (
        <div className="tableau">
          <table>
            <thead>
              <tr>
                <th>Reçu</th>
                <th>N° suivi</th>
                <th>Catégorie</th>
                <th>Gravité</th>
                <th>Lieu</th>
                <th>Observateur</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((s) => (
                <tr key={s.id}>
                  <td data-titre="Reçu">{fDateHeure(s.recu_le)}</td>
                  <td data-titre="N° suivi"><Link to={`/signalements/${s.id}`}><code>{s.numero_suivi ?? `#${s.id}`}</code></Link>{s.photos > 0 && <span className="aide"> · {s.photos} photo{s.photos > 1 ? 's' : ''}</span>}</td>
                  <td data-titre="Catégorie">{libelle(CATEGORIES, s.categorie)}</td>
                  <td data-titre="Gravité"><Gravite v={s.gravite} libelle={libelle(GRAVITES, s.gravite)} /></td>
                  <td data-titre="Lieu">{s.lieu ?? '—'}{s.bureau_vote && <span className="aide"> · {s.bureau_vote}</span>}</td>
                  <td data-titre="Observateur">{s.observateur ? (peut('observateurs.lire') ? <Link to={`/observateurs/${s.observateur}`}><code>{s.observateur}</code></Link> : <code>{s.observateur}</code>) : (s.source ?? '—')}</td>
                  <td data-titre="Statut"><StatutSignalement statut={s.statut} /></td>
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
