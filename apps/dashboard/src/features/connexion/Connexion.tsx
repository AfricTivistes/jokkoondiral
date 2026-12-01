import { useIsAuthenticated, useLogin } from '@refinedev/core';
import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router';

export function Connexion() {
  const { mutate: connecter, isPending, data } = useLogin<{ email: string; mot_de_passe: string }>();
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const { data: auth } = useIsAuthenticated();
  const [params] = useSearchParams();
  const erreur = data && !data.success ? data.error?.message : null;

  // Déjà connecté : retour à la page demandée (paramètre « to » posé par CatchAllNavigate).
  if (auth?.authenticated) {
    const vers = params.get('to');
    return <Navigate to={vers && vers.startsWith('/') && !vers.startsWith('//') ? vers : '/'} replace />;
  }

  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    connecter({ email, mot_de_passe: mdp });
  };

  return (
    <main className="page-connexion">
      <form className="carte connexion" onSubmit={envoyer}>
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Jokkoondiral" className="logo" />
        <h1>Espace coordination</h1>
        <label>
          E-mail
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Mot de passe
          <input type="password" autoComplete="current-password" required value={mdp} onChange={(e) => setMdp(e.target.value)} />
        </label>
        {erreur && <p className="etat-erreur" role="alert">{erreur}</p>}
        <button className="btn btn-principal" type="submit" disabled={isPending}>{isPending ? 'Connexion…' : 'Se connecter'}</button>
        <p className="aide">Compte créé par l'administrateur de l'instance (<code>pnpm comptes ajouter</code>).</p>
      </form>
    </main>
  );
}
