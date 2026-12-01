// Comptes de l'équipe (super admin seulement, ADR-0014) : liste et création.
// Le mot de passe temporaire n'est affiché qu'une fois : le transmettre de vive voix ou par un canal sûr.

import { useList, useInvalidate } from '@refinedev/core';
import { LIBELLES_ROLES, ROLES, type Role } from '@jokkoondiral/shared';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Badge, Etat, Titre } from '../../components/ui';
import { appeler } from '../../lib/api';
import { fDepuis } from '../../lib/format';

export interface CompteLigne {
  id: string;
  email: string;
  role: Role;
  actif: boolean;
  doit_changer_mdp: boolean;
  derniere_connexion: string | null;
}

export function RoleBadge({ role }: { role: Role }) {
  return <Badge ton={role === 'admin' ? 'alerte' : 'neutre'}>{LIBELLES_ROLES[role]?.nom ?? role}</Badge>;
}

/** Mot de passe temporaire, affiché une seule fois. */
export function MotDePasseTemporaire({ email, mdp }: { email: string; mdp: string }) {
  const [copie, setCopie] = useState(false);
  return (
    <section className="carte secret" role="status">
      <h2>Mot de passe temporaire de {email}</h2>
      <p className="mdp"><code>{mdp}</code></p>
      <div className="actions">
        <button className="btn" onClick={() => navigator.clipboard.writeText(mdp).then(() => setCopie(true), () => {})}>{copie ? 'Copié ✓' : 'Copier'}</button>
      </div>
      <p className="aide">Affiché une seule fois. À transmettre de vive voix ou par un canal sûr ; la personne devra le changer à sa première connexion.</p>
    </section>
  );
}

const ROLES_ATTRIBUABLES = ROLES.filter((r) => r !== 'admin');

export function ListeComptes() {
  const { result, query } = useList<CompteLigne>({ resource: 'comptes', pagination: { mode: 'off' } });
  const invalider = useInvalidate();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('coordinateur');
  const [cree, setCree] = useState<{ email: string; mdp: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const creer = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      const r = await appeler<{ compte: CompteLigne; mot_de_passe_temporaire: string }>('/comptes', { body: { email, role } });
      setCree({ email: r.compte.email, mdp: r.mot_de_passe_temporaire });
      setEmail('');
      await invalider({ resource: 'comptes', invalidates: ['list'] });
    } catch (err) {
      setErreur((err as { message?: string }).message ?? 'Erreur');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <>
      <Titre>Comptes de l'équipe</Titre>
      <p className="aide">Vous êtes le super admin : vous seul créez les comptes et attribuez les rôles. Un compte par personne, jamais partagé.</p>

      {cree && <MotDePasseTemporaire email={cree.email} mdp={cree.mdp} />}

      <div className="deux-colonnes">
        <section className="carte">
          <h2>Nouveau compte</h2>
          <form className="formulaire" onSubmit={creer}>
            <label>
              E-mail
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom@mon-osc.org" />
            </label>
            <label>
              Rôle
              <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {ROLES_ATTRIBUABLES.map((r) => <option key={r} value={r}>{LIBELLES_ROLES[r].nom}</option>)}
              </select>
              <span className="aide">{LIBELLES_ROLES[role].description}</span>
            </label>
            {erreur && <p className="etat-erreur" role="alert">{erreur}</p>}
            <button className="btn btn-principal" type="submit" disabled={envoi}>{envoi ? 'Création…' : 'Créer le compte'}</button>
          </form>
        </section>
        <section className="carte">
          <h2>Les rôles</h2>
          <dl className="infos">
            {ROLES.map((r) => (
              <div key={r} style={{ display: 'contents' }}><dt><RoleBadge role={r} /></dt><dd>{LIBELLES_ROLES[r].description}</dd></div>
            ))}
          </dl>
        </section>
      </div>

      <Etat chargement={query.isLoading} erreur={query.error} />
      {result.data.length > 0 && (
        <div className="tableau">
          <table>
            <thead>
              <tr><th>E-mail</th><th>Rôle</th><th>État</th><th>Dernière connexion</th></tr>
            </thead>
            <tbody>
              {result.data.map((c) => (
                <tr key={c.id}>
                  <td data-titre="E-mail"><Link to={`/comptes/${c.id}`}>{c.email}</Link></td>
                  <td data-titre="Rôle"><RoleBadge role={c.role} /></td>
                  <td data-titre="État">
                    {c.actif ? <Badge ton="ok">Actif</Badge> : <Badge ton="danger">Désactivé</Badge>}
                    {c.doit_changer_mdp && <span className="aide"> · mot de passe temporaire</span>}
                  </td>
                  <td data-titre="Dernière connexion">{fDepuis(c.derniere_connexion)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
