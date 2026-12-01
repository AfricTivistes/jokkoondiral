// Mon compte : rôle, droits et changement du mot de passe (imposé après un mot de passe temporaire).

import { useQueryClient } from '@tanstack/react-query';
import { LIBELLES_ROLES } from '@jokkoondiral/shared';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Titre } from '../../components/ui';
import { appeler } from '../../lib/api';
import { useDroits } from '../../lib/droits';
import { oublierIdentite } from '../../providers/authProvider';

export function MonCompte() {
  const { identite } = useDroits();
  const client = useQueryClient();
  const aller = useNavigate();
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  if (!identite) return null;
  const impose = identite.doit_changer_mdp;

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (nouveau !== confirmation) return setErreur('Les deux saisies du nouveau mot de passe diffèrent.');
    setEnvoi(true);
    try {
      await appeler('/moi/mot-de-passe', { body: { actuel, nouveau } });
      setFait(true);
      setActuel('');
      setNouveau('');
      setConfirmation('');
      oublierIdentite();
      // Identité (rôle, obligation de changement) et données : tout est relu.
      await client.invalidateQueries();
      if (impose) aller('/');
    } catch (err) {
      setErreur((err as { message?: string }).message ?? 'Erreur');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <>
      <Titre>Mon compte</Titre>
      {impose && (
        <p className="etat-erreur" role="alert">
          Votre mot de passe est temporaire : choisissez-en un nouveau pour accéder au dashboard.
        </p>
      )}
      <div className="deux-colonnes">
        <section className="carte">
          <h2>Mon rôle</h2>
          <dl className="infos">
            <dt>E-mail</dt><dd>{identite.email}</dd>
            <dt>Rôle</dt><dd><b>{LIBELLES_ROLES[identite.role]?.nom}</b></dd>
          </dl>
          <p className="aide">{LIBELLES_ROLES[identite.role]?.description}</p>
        </section>
        <section className="carte">
          <h2>Changer mon mot de passe</h2>
          <form className="formulaire" onSubmit={envoyer}>
            <label>
              {impose ? 'Mot de passe temporaire reçu' : 'Mot de passe actuel'}
              <input type="password" autoComplete="current-password" required value={actuel} onChange={(e) => setActuel(e.target.value)} />
            </label>
            <label>
              Nouveau mot de passe (12 caractères au moins)
              <input type="password" autoComplete="new-password" required minLength={12} value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
            </label>
            <label>
              Confirmer le nouveau mot de passe
              <input type="password" autoComplete="new-password" required minLength={12} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
            </label>
            {erreur && <p className="etat-erreur" role="alert">{erreur}</p>}
            {fait && !impose && <p className="etat-ok" role="status">Mot de passe changé.</p>}
            <button className="btn btn-principal" type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Changer le mot de passe'}</button>
          </form>
        </section>
      </div>
    </>
  );
}
