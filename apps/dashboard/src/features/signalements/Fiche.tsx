// Fiche d'un signalement et décision de vérification (outil M1).
// Chaque décision s'ajoute à l'historique (qui, quand, pourquoi) ; seuls les signalements
// « Vérifié » sont destinés à la carte publique (D1).

import { useCustomMutation, useInvalidate, useOne } from '@refinedev/core';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { Etat, Gravite, StatutSignalement, Titre } from '../../components/ui';
import { useDroits } from '../../lib/droits';
import { CATEGORIES, CONFIANCES, fDateHeure, fDepuis, GRAVITES, libelle, SOURCES_INFORMATION } from '../../lib/format';

interface Decision {
  statut: string;
  motif: string | null;
  note: string | null;
  quand: string;
  par: string | null;
}

interface Signalement {
  id: number;
  numero_suivi: string | null;
  titre: string | null;
  description: string | null;
  statut: string;
  source: string | null;
  recu_le: string | null;
  heure_declaree: string | null;
  lieu: string | null;
  latitude: number | null;
  longitude: number | null;
  categorie: string | null;
  gravite: string | null;
  source_information: string | null;
  confiance: string | null;
  extra: Record<string, unknown> | null;
  protocole: string | null;
  photos: number;
  observateur: string | null;
  bureau_vote: string | null;
  telephone: string | null;
  decisions: Decision[];
}

const ACTION: Record<string, string> = { verified: 'Vérifié', rejected: 'Rejeté', pending: 'Remis à vérifier' };
const valeurExtra = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function FicheSignalement() {
  const { id = '' } = useParams();
  const { result: s, query } = useOne<Signalement>({ resource: 'signalements', id });
  const { peut } = useDroits();
  const { mutateAsync, mutation } = useCustomMutation();
  const invalider = useInvalidate();
  const [choix, setChoix] = useState<'verified' | 'rejected' | null>(null);
  const [motif, setMotif] = useState('');
  const [note, setNote] = useState('');

  const decider = async (statut: 'verified' | 'rejected' | 'pending') => {
    const ok = await mutateAsync({
      url: `/signalements/${id}/decision`,
      method: 'post',
      values: { statut, motif: motif || undefined, note: note || undefined },
      successNotification: false,
      errorNotification: false,
    }).then(() => true, () => false);
    if (!ok) return;
    setChoix(null);
    setMotif('');
    setNote('');
    await query.refetch();
    await invalider({ resource: 'signalements', invalidates: ['list'] });
  };

  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    if (choix) void decider(choix);
  };

  if (!s || !('decisions' in s)) return <Etat chargement={query.isLoading} erreur={query.error} />;
  const carte = s.latitude !== null && s.longitude !== null
    ? `https://www.openstreetmap.org/?mlat=${s.latitude}&mlon=${s.longitude}#map=17/${s.latitude}/${s.longitude}`
    : null;
  const extras = s.extra ? Object.entries(s.extra) : [];

  return (
    <>
      <Titre actions={<Link className="btn btn-discret" to="/signalements">← Liste</Link>}>
        <code>{s.numero_suivi ?? `#${s.id}`}</code> <StatutSignalement statut={s.statut} />
      </Titre>

      <div className="deux-colonnes">
        <section className="carte">
          <h2>Signalement</h2>
          <dl className="infos">
            <dt>Catégorie</dt><dd>{libelle(CATEGORIES, s.categorie)}</dd>
            <dt>Gravité</dt><dd><Gravite v={s.gravite} libelle={libelle(GRAVITES, s.gravite)} /></dd>
            <dt>Heure de l'incident</dt><dd>{fDateHeure(s.heure_declaree)}</dd>
            <dt>Reçu</dt><dd>{fDateHeure(s.recu_le)} <span className="aide">({fDepuis(s.recu_le)})</span></dd>
            <dt>Lieu</dt>
            <dd>
              {s.lieu ?? '—'}
              {carte && <> · <a href={carte} target="_blank" rel="noopener noreferrer">voir sur la carte ↗</a></>}
              {s.latitude !== null && <div className="aide">{s.latitude}, {s.longitude}</div>}
            </dd>
            <dt>Comment il le sait</dt><dd>{libelle(SOURCES_INFORMATION, s.source_information)}</dd>
            <dt>Confiance</dt><dd>{libelle(CONFIANCES, s.confiance)}</dd>
            <dt>Photos</dt><dd>{s.photos > 0 ? `${s.photos} annoncée${s.photos > 1 ? 's' : ''} (consultation avec le coffre des preuves, M2)` : 'aucune'}</dd>
          </dl>
          <h2>Description</h2>
          <p className="description">{s.description || <span className="aide">Pas de description.</span>}</p>
          {extras.length > 0 && (
            <>
              <h2>Questions complémentaires</h2>
              <dl className="infos">
                {extras.map(([k, v]) => (
                  <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{valeurExtra(v)}</dd></div>
                ))}
              </dl>
            </>
          )}
        </section>

        <div className="pile">
          {peut('signalements.decider') && <section className="carte">
            <h2>Vérification</h2>
            {mutation.error && <p className="etat-erreur" role="alert">{mutation.error.message}</p>}
            {!choix ? (
              <div className="actions">
                {s.statut !== 'verified' && <button className="btn btn-principal" onClick={() => setChoix('verified')}>✓ Vérifié</button>}
                {s.statut !== 'rejected' && <button className="btn btn-danger" onClick={() => setChoix('rejected')}>✕ Rejeter</button>}
                {s.statut !== 'pending' && <button className="btn btn-discret" disabled={mutation.isPending} onClick={() => decider('pending')}>Remettre à vérifier</button>}
              </div>
            ) : (
              <form className="formulaire" onSubmit={envoyer}>
                <p><b>{choix === 'verified' ? 'Marquer comme vérifié' : 'Rejeter ce signalement'}</b></p>
                <label>
                  {choix === 'rejected' ? 'Motif du rejet (obligatoire)' : 'Motif (facultatif)'}
                  <input value={motif} maxLength={500} required={choix === 'rejected'} onChange={(e) => setMotif(e.target.value)}
                    placeholder={choix === 'rejected' ? 'ex. doublon, information non confirmée, hors sujet' : 'ex. confirmé par un second observateur'} />
                </label>
                <label>
                  Note interne (facultative)
                  <textarea value={note} maxLength={2000} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="Visible par la coordination seulement" />
                </label>
                <div className="actions">
                  <button className={`btn ${choix === 'verified' ? 'btn-principal' : 'btn-danger'}`} type="submit" disabled={mutation.isPending}>
                    {mutation.isPending ? 'Enregistrement…' : 'Confirmer'}
                  </button>
                  <button className="btn btn-discret" type="button" onClick={() => setChoix(null)}>Annuler</button>
                </div>
              </form>
            )}
            <p className="aide">Seuls les signalements vérifiés sont destinés à la carte publique.</p>
          </section>}

          <section className="carte">
            <h2>Observateur</h2>
            <dl className="infos">
              <dt>Pseudonyme</dt><dd>{s.observateur ? (peut('observateurs.lire') ? <Link to={`/observateurs/${s.observateur}`}><code>{s.observateur}</code></Link> : <code>{s.observateur}</code>) : (s.source ?? '—')}</dd>
              {peut('observateurs.lire') && <><dt>Bureau / lieu</dt><dd>{s.bureau_vote ?? '—'}</dd></>}
              {peut('observateurs.lire') && <><dt>Téléphone</dt><dd>{s.telephone ? <code>{s.telephone}…</code> : '—'}</dd></>}
            </dl>
          </section>

          <section className="carte">
            <h2>Historique</h2>
            <Etat vide={s.decisions.length === 0 && 'Aucune décision pour l\'instant.'} />
            <ul className="liste-simple historique">
              {s.decisions.map((d, i) => (
                <li key={i}>
                  <div><b>{ACTION[d.statut] ?? d.statut}</b> <span className="aide">· {d.par ?? 'inconnu'} · {fDateHeure(d.quand)}</span></div>
                  {d.motif && <div>Motif : {d.motif}</div>}
                  {d.note && <div className="aide">Note : {d.note}</div>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
