import { useLogout } from '@refinedev/core';
import type { Permission } from '@jokkoondiral/shared';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { useDroits } from '../lib/droits';

const MENU: { vers: string; libelle: string; fin?: boolean; permission?: Permission }[] = [
  { vers: '/', libelle: 'Accueil', fin: true },
  { vers: '/observateurs', libelle: 'Observateurs', permission: 'observateurs.lire' },
  { vers: '/signalements', libelle: 'Signalements', permission: 'signalements.lire' },
  { vers: '/comptes', libelle: 'Comptes', permission: 'comptes.gerer' },
];

export function Layout() {
  const { identite: moi, peut, libelleRole } = useDroits();
  const { mutate: deconnecter } = useLogout();
  const { pathname } = useLocation();

  // Mot de passe temporaire : seule la page « Mon compte » est accessible.
  if (moi?.doit_changer_mdp && pathname !== '/mon-compte') return <Navigate to="/mon-compte" replace />;

  return (
    <div className="appli">
      <header className="barre">
        <Link className="marque" to="/">
          <span className="pastille"><img src={`${import.meta.env.BASE_URL}icone.svg`} alt="" width={28} height={32} /></span>
          <span><b>Jokko</b>ondiral <small>coordination</small></span>
        </Link>
        <nav className="menu" aria-label="Menu principal">
          {!moi?.doit_changer_mdp && MENU.filter((m) => !m.permission || peut(m.permission)).map((m) => (
            <NavLink key={m.vers} to={m.vers} end={m.fin}>{m.libelle}</NavLink>
          ))}
        </nav>
        <div className="compte">
          {moi && (
            <Link to="/mon-compte" className="moi" title="Mon compte">
              <span className="email">{moi.email}</span> <span className="role">{libelleRole}</span>
            </Link>
          )}
          <button className="btn btn-discret" onClick={() => deconnecter()}>Déconnexion</button>
        </div>
      </header>
      <main className="contenu">
        <Outlet />
      </main>
    </div>
  );
}
