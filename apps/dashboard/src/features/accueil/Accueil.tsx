import { useCustom } from '@refinedev/core';
import { Link } from 'react-router';
import { Badge, Etat, Titre } from '../../components/ui';
import { fDepuis } from '../../lib/format';
import { useDroits } from '../../lib/droits';

interface Sante {
  ok: boolean;
  identification: string;
  registre: string | null;
  gestion_observateurs: boolean;
  depots: { nom: string; role: string; ok: boolean; detail?: string }[];
}
interface Resume {
  signalements: { total: number; dernieres_24h: number };
  observateurs: { actifs: number; telephones_actifs: number } | null;
}
interface Journal {
  data: { email: string | null; action: string; cible: string | null; quand: string }[];
}

const ACTIONS: Record<string, string> = {
  connexion: 'Connexion',
  'connexion.echec': 'Connexion refusée',
  'observateur.creer': 'Observateur créé',
  'observateur.lien': 'Nouveau lien',
  'observateur.desactiver': 'Observateur désactivé',
  'observateur.reactiver': 'Observateur réactivé',
  'appareil.revoquer': 'Téléphone révoqué',
  'signalement.verified': 'Signalement vérifié',
  'signalement.rejected': 'Signalement rejeté',
  'signalement.pending': 'Signalement remis à vérifier',
  'compte.creer': 'Compte créé',
  'compte.role': 'Rôle changé',
  'compte.desactiver': 'Compte désactivé',
  'compte.reactiver': 'Compte réactivé',
  'compte.reinitialiser': 'Mot de passe réinitialisé',
  'compte.transferer_admin': 'Super admin transféré',
  'compte.mot_de_passe': 'Mot de passe changé',
};

export function Accueil() {
  const { peut } = useDroits();
  const voitObservateurs = peut('observateurs.lire');
  const voitJournal = peut('journal.lire');
  const sante = useCustom<Sante>({ url: '/sante', method: 'get' });
  const resume = useCustom<Resume>({ url: '/resume', method: 'get', queryOptions: { refetchInterval: 30_000 } });
  const journal = useCustom<Journal>({ url: '/journal', method: 'get', config: { filters: [{ field: 'limite', operator: 'eq', value: 10 }] }, queryOptions: { enabled: voitJournal } });
  // Refine v5 : `result.data` vaut {} tant que la requête n'a pas abouti.
  const r: Partial<Resume> = resume.result?.data ?? {};
  const s: Sante | null = sante.result?.data && 'depots' in sante.result.data ? sante.result.data : null;
  const lignes = journal.result?.data?.data;

  return (
    <>
      <Titre actions={peut('observateurs.gerer') ? <Link className="btn btn-principal" to="/observateurs/nouveau">+ Nouvel observateur</Link> : undefined}>Tableau de bord</Titre>

      <section className="chiffres">
        {voitObservateurs && (
          <>
            <Link to="/observateurs?filters[0][field]=statut&filters[0][operator]=eq&filters[0][value]=actif" className="carte chiffre">
              <span className="valeur">{r.observateurs?.actifs ?? '—'}</span>
              <span>observateurs actifs</span>
            </Link>
            <div className="carte chiffre">
              <span className="valeur">{r.observateurs?.telephones_actifs ?? '—'}</span>
              <span>téléphones activés</span>
            </div>
          </>
        )}
        <Link to="/signalements" className="carte chiffre">
          <span className="valeur">{r.signalements?.dernieres_24h ?? '—'}</span>
          <span>signalements sur 24 h</span>
        </Link>
        <Link to="/signalements" className="carte chiffre">
          <span className="valeur">{r.signalements?.total ?? '—'}</span>
          <span>signalements au total</span>
        </Link>
      </section>

      <div className="deux-colonnes">
        <section className="carte">
          <h2>État du serveur</h2>
          <Etat chargement={sante.query.isLoading} erreur={sante.query.error} />
          {s && (
            <>
              <p>
                {s.ok ? <Badge ton="ok">Tout fonctionne</Badge> : <Badge ton="danger">Problème détecté</Badge>}{' '}
                Identification : <b>{s.identification}</b> · registre : <b>{s.registre ?? 'aucun'}</b>
              </p>
              {!s.gestion_observateurs && <p className="etat-erreur">La gestion des observateurs demande le registre PostgreSQL (REGISTRE_OBSERVATEURS=postgres).</p>}
              <ul className="liste-simple">
                {s.depots.map((d) => (
                  <li key={`${d.nom}-${d.role}`}>
                    {d.ok ? '✅' : '❌'} {d.nom} <span className="aide">({d.role}{d.detail ? ` · ${d.detail}` : ''})</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {voitJournal && <section className="carte">
          <h2>Dernières actions</h2>
          <Etat chargement={journal.query.isLoading} erreur={journal.query.error} vide={lignes?.length === 0 && 'Aucune action.'} />
          <ul className="liste-simple">
            {lignes?.map((l, i) => (
              <li key={i}>
                <b>{ACTIONS[l.action] ?? l.action}</b>{' '}
                {l.cible && (l.action.startsWith('signalement.') ? <Link to={`/signalements/${l.cible}`}><code>#{l.cible}</code></Link> : <code>{l.cible}</code>)}
                <span className="aide"> · {l.email ?? 'inconnu'} · {fDepuis(l.quand)}</span>
              </li>
            ))}
          </ul>
        </section>}
      </div>
    </>
  );
}
