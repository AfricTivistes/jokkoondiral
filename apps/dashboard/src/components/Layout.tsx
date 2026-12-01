import { useGetIdentity, useLogout } from '@refinedev/core';
import { Link, NavLink, Outlet } from 'react-router';
import type { Identite } from '../providers/authProvider';

const MENU = [
  { vers: '/', libelle: 'Accueil', fin: true },
  { vers: '/observateurs', libelle: 'Observateurs' },
  { vers: '/signalements', libelle: 'Signalements' },
];

export function Layout() {
  const { data: moi } = useGetIdentity<Identite>();
  const { mutate: deconnecter } = useLogout();

  return (
    <div className="appli">
      <header className="barre">
        <Link className="marque" to="/">
          <span className="pastille"><img src={`${import.meta.env.BASE_URL}icone.svg`} alt="" width={28} height={32} /></span>
          <span><b>Jokko</b>ondiral <small>coordination</small></span>
        </Link>
        <nav className="menu" aria-label="Menu principal">
          {MENU.map((m) => (
            <NavLink key={m.vers} to={m.vers} end={m.fin}>{m.libelle}</NavLink>
          ))}
        </nav>
        <div className="compte">
          {moi && <span title={moi.role}>{moi.email}</span>}
          <button className="btn btn-discret" onClick={() => deconnecter()}>Déconnexion</button>
        </div>
      </header>
      <main className="contenu">
        <Outlet />
      </main>
    </div>
  );
}
