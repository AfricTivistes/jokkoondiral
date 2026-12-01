// Fiche d'un compte (super admin) : rôle, activation, mot de passe temporaire, transfert du rôle de super admin.

import { useInvalidate, useOne } from '@refinedev/core';
import { LIBELLES_ROLES, ROLES, type Role } from '@jokkoondiral/shared';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { Badge, Etat, Titre } from '../../components/ui';
import { appeler } from '../../lib/api';
import { fDateHeure } from '../../lib/format';
import { useDroits } from '../../lib/droits';
import { authProvider } from '../../providers/authProvider';
import { MotDePasseTemporaire, RoleBadge, type CompteLigne } from './Liste';

export function FicheCompte() {
  const { id = '' } = useParams();
  const { result: c, query } = useOne<CompteLigne>({ resource: 'comptes', id });
  const { identite } = useDroits();
  const invalider = useInvalidate();
  const [erreur, setErreur] = useState<string | null>(null);
  const [mdp, setMdp] = useState<string | null>(null);
  const [transfert, setTransfert] = useState(false);
  const [monMdp, setMonMdp] = useState('');
  const [envoi, setEnvoi] = useState(false);

  if (!c || !('email' in c)) return <Etat chargement={query.isLoading} erreur={query.error} />;
  const soiMeme = identite?.email === c.email;

  const agir = async (chemin: string, corps: Record<string, unknown> = {}, confirmation?: string) => {
    if (confirmation && !window.confirm(confirmation)) return null;
    setErreur(null);
    setEnvoi(true);
    try {
      const r = await appeler<Record<string, unknown>>(`/comptes/${c.id}${chemin}`, { body: corps });
      await query.refetch();
      await invalider({ resource: 'comptes', invalidates: ['list'] });
      return r;
    } catch (e) {
      setErreur((e as { message?: string }).message ?? 'Erreur');
      return null;
    } finally {
      setEnvoi(false);
    }
  };

  const transferer = async (e: FormEvent) => {
    e.preventDefault();
    const r = await agir('/transferer-admin', { mot_de_passe: monMdp }, `Transférer le rôle de super admin à ${c.email} ? Vous deviendrez coordinateur et serez déconnecté.`);
    if (r) await authProvider.logout({}).then(() => window.location.assign(`${import.meta.env.BASE_URL}connexion`));
  };

  return (
    <>
      <Titre actions={<Link className="btn btn-discret" to="/comptes">← Comptes</Link>}>
        {c.email} <RoleBadge role={c.role} /> {!c.actif && <Badge ton="danger">Désactivé</Badge>}
      </Titre>
      {erreur && <p className="etat-erreur" role="alert">{erreur}</p>}
      {mdp && <MotDePasseTemporaire email={c.email} mdp={mdp} />}

      <div className="deux-colonnes">
        <section className="carte">
          <h2>Compte</h2>
          <dl className="infos">
            <dt>Rôle</dt><dd>{LIBELLES_ROLES[c.role]?.description}</dd>
            <dt>Dernière connexion</dt><dd>{fDateHeure(c.derniere_connexion)}</dd>
            <dt>Mot de passe</dt><dd>{c.doit_changer_mdp ? 'temporaire (à changer à la connexion)' : 'choisi par la personne'}</dd>
          </dl>
          {c.role !== 'admin' && (
            <label>
              Changer le rôle
              <select value={c.role} disabled={envoi} onChange={(e) => agir('/role', { role: e.target.value as Role }, `Passer ${c.email} en « ${LIBELLES_ROLES[e.target.value as Role].nom} » ? Ses sessions ouvertes seront fermées.`)}>
                {ROLES.filter((r) => r !== 'admin').map((r) => <option key={r} value={r}>{LIBELLES_ROLES[r].nom}</option>)}
              </select>
            </label>
          )}
          {c.role === 'admin' && <p className="aide">Le super admin ne change de rôle qu'en transférant ce rôle à quelqu'un d'autre.</p>}
        </section>

        {!soiMeme && (
          <section className="carte">
            <h2>Actions</h2>
            <div className="actions">
              <button className="btn" disabled={envoi} onClick={async () => { const r = await agir('/reinitialiser', {}, `Créer un nouveau mot de passe temporaire pour ${c.email} ? L'ancien ne marchera plus.`); if (r) setMdp(String(r.mot_de_passe_temporaire)); }}>
                Réinitialiser le mot de passe
              </button>
              {c.actif ? (
                <button className="btn btn-danger" disabled={envoi || c.role === 'admin'} onClick={() => agir('/desactiver', {}, `Désactiver ${c.email} ? Ses sessions sont fermées immédiatement.`)}>Désactiver</button>
              ) : (
                <button className="btn" disabled={envoi} onClick={() => agir('/reactiver')}>Réactiver</button>
              )}
            </div>
            {c.actif && c.role !== 'admin' && (
              !transfert ? (
                <p><button className="btn btn-discret" onClick={() => setTransfert(true)}>Transférer le rôle de super admin à ce compte…</button></p>
              ) : (
                <form className="formulaire" onSubmit={transferer}>
                  <p><b>Transférer le rôle de super admin</b></p>
                  <p className="aide">{c.email} deviendra le seul super admin. Vous deviendrez coordinateur.</p>
                  <label>
                    Votre mot de passe (confirmation)
                    <input type="password" autoComplete="current-password" required value={monMdp} onChange={(e) => setMonMdp(e.target.value)} />
                  </label>
                  <div className="actions">
                    <button className="btn btn-danger" type="submit" disabled={envoi}>Transférer</button>
                    <button className="btn btn-discret" type="button" onClick={() => setTransfert(false)}>Annuler</button>
                  </div>
                </form>
              )
            )}
          </section>
        )}
      </div>
    </>
  );
}
