import { useCustomMutation, useInvalidate, useOne } from '@refinedev/core';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { QrLien } from '../../components/QrLien';
import { Badge, Etat, StatutObservateur, Titre } from '../../components/ui';
import { fDate, fDateHeure, fDepuis, finDeJournee } from '../../lib/format';

interface Fiche {
  code: string;
  bureau_vote: string | null;
  actif: boolean;
  expire_le: string | null;
  expire: boolean;
  telephone_enregistre: boolean;
  lien_activation: string | null;
  appareils: { id: string; cree_le: string; dernier_usage: string | null; revoque_le: string | null }[];
}

export function FicheObservateur() {
  const { id = '' } = useParams();
  const code = id.toUpperCase();
  const { result: o, query } = useOne<Fiche>({ resource: 'observateurs', id: code });
  const { mutateAsync, mutation } = useCustomMutation();
  const invalider = useInvalidate();
  const [lien, setLien] = useState<{ lien: string; lien_expire_le: string } | null>(null);
  const [nouvelleFin, setNouvelleFin] = useState('');

  const agir = async (chemin: string, confirmation?: string, valeurs: Record<string, unknown> = {}) => {
    if (confirmation && !window.confirm(confirmation)) return null;
    const r = await mutateAsync({ url: `/observateurs/${code}${chemin}`, method: 'post', values: valeurs, successNotification: false, errorNotification: false }).catch(() => null);
    await query.refetch();
    await invalider({ resource: 'observateurs', invalidates: ['list'] });
    return r;
  };

  const nouveauLien = async () => {
    const r = await agir('/lien', o?.lien_activation ? 'Le lien en attente ne marchera plus. Générer un nouveau lien ?' : undefined);
    if (r) setLien(r.data as unknown as { lien: string; lien_expire_le: string });
  };

  const revoquer = async (appareilId: string) => {
    if (!window.confirm('Révoquer ce téléphone ? Ses envois seront refusés immédiatement. Les autres téléphones de l\'observateur continuent.')) return;
    await mutateAsync({ url: `/appareils/${appareilId}/revoquer`, method: 'post', values: {}, successNotification: false, errorNotification: false }).catch(() => null);
    await query.refetch();
    await invalider({ resource: 'observateurs', invalidates: ['list'] });
  };

  if (!o) return <Etat chargement={query.isLoading} erreur={query.error} />;
  const lienAffiche = lien ?? (o.lien_activation ? { lien: o.lien_activation, lien_expire_le: '' } : null);

  return (
    <>
      <Titre actions={<Link className="btn btn-discret" to="/observateurs">← Liste</Link>}>
        <code>{o.code}</code> <StatutObservateur actif={o.actif} expire_le={o.expire_le} />
      </Titre>

      {mutation.error && <p className="etat-erreur" role="alert">{mutation.error.message}</p>}

      <div className="deux-colonnes">
        <section className="carte">
          <h2>Informations</h2>
          <dl className="infos">
            <dt>Bureau / lieu</dt><dd>{o.bureau_vote ?? '—'}</dd>
            <dt>Fin d'accès</dt><dd>{fDate(o.expire_le)}{o.expire && <> · <Badge ton="neutre">dépassée</Badge></>}</dd>
            <dt>Téléphone</dt><dd>{o.telephone_enregistre ? 'enregistré (chiffré)' : 'non renseigné'}</dd>
          </dl>
          <div className="actions">
            {o.actif && !o.expire && <button className="btn btn-principal" disabled={mutation.isPending} onClick={nouveauLien}>Nouveau lien + QR</button>}
            {o.actif ? (
              <button className="btn btn-danger" disabled={mutation.isPending} onClick={() => agir('/desactiver', `Désactiver ${o.code} ? Tous ses téléphones seront refusés.`)}>Désactiver</button>
            ) : (
              <button className="btn" disabled={mutation.isPending} onClick={() => agir('/reactiver', `Réactiver ${o.code} ? Ses téléphones non révoqués refonctionneront.`)}>Réactiver</button>
            )}
          </div>
          {(o.expire || !o.actif) && (
            <form className="ligne" onSubmit={(e) => { e.preventDefault(); void agir('/reactiver', undefined, { expire_le: finDeJournee(nouvelleFin) ?? null }); }}>
              <label>
                Réactiver avec une nouvelle fin d'accès
                <input type="date" value={nouvelleFin} required onChange={(e) => setNouvelleFin(e.target.value)} />
              </label>
              <button className="btn" type="submit" disabled={mutation.isPending}>Appliquer</button>
            </form>
          )}
        </section>

        <section className="carte">
          <h2>Téléphones activés</h2>
          <Etat vide={o.appareils.length === 0 && 'Aucun téléphone activé pour l\'instant.'} />
          <ul className="liste-simple">
            {o.appareils.map((a, i) => (
              <li key={a.id} className={a.revoque_le ? 'revoque' : undefined}>
                <b>Téléphone {o.appareils.length - i}</b> · activé le {fDateHeure(a.cree_le)} · dernier envoi {fDepuis(a.dernier_usage)}
                {a.revoque_le ? (
                  <> · <Badge ton="danger">révoqué le {fDateHeure(a.revoque_le)}</Badge></>
                ) : (
                  <button className="btn btn-discret btn-petit" disabled={mutation.isPending} onClick={() => revoquer(a.id)}>Révoquer</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {lienAffiche && o.actif && (
        <>
          <h2 className="non-imprimable">Lien d'activation en attente</h2>
          <QrLien code={o.code} bureau={o.bureau_vote} lien={lienAffiche.lien} expire_le={lienAffiche.lien_expire_le || null} />
        </>
      )}
    </>
  );
}
