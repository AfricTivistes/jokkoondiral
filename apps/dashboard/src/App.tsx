// Dashboard de la coordination (outils R5, S1, M1) — version lite.
// Refine v5 headless : données et session via l'API d'administration de apps/webhooks.

import { Authenticated, Refine } from '@refinedev/core';
import routerProvider, { CatchAllNavigate } from '@refinedev/react-router';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { Accueil } from './features/accueil/Accueil';
import { Connexion } from './features/connexion/Connexion';
import { CreerObservateur } from './features/observateurs/Creer';
import { FicheObservateur } from './features/observateurs/Fiche';
import { ListeObservateurs } from './features/observateurs/Liste';
import { FicheSignalement } from './features/signalements/Fiche';
import { ListeSignalements } from './features/signalements/Liste';
import { ListeComptes } from './features/comptes/Liste';
import { FicheCompte } from './features/comptes/Fiche';
import { MonCompte } from './features/moncompte/MonCompte';
import { Exige } from './lib/droits';
import { accessControlProvider, authProvider } from './providers/authProvider';
import { dataProvider } from './providers/dataProvider';

const resources = [
  { name: 'observateurs', list: '/observateurs', create: '/observateurs/nouveau', show: '/observateurs/:id', meta: { label: 'Observateurs' } },
  { name: 'signalements', list: '/signalements', show: '/signalements/:id', meta: { label: 'Signalements' } },
  { name: 'comptes', list: '/comptes', show: '/comptes/:id', meta: { label: 'Comptes' } },
];

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Refine
        routerProvider={routerProvider}
        dataProvider={dataProvider}
        authProvider={authProvider}
        accessControlProvider={accessControlProvider}
        resources={resources}
        options={{
          // Aucune donnée envoyée à des tiers depuis l'outil de la coordination.
          disableTelemetry: true,
          syncWithLocation: true,
          reactQuery: { clientConfig: { defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } } },
        }}
      >
        <Routes>
          <Route
            element={
              <Authenticated key="prive" fallback={<CatchAllNavigate to="/connexion" />}>
                <Layout />
              </Authenticated>
            }
          >
            <Route index element={<Accueil />} />
            <Route path="/observateurs">
              <Route index element={<Exige permission="observateurs.lire"><ListeObservateurs /></Exige>} />
              <Route path="nouveau" element={<Exige permission="observateurs.gerer"><CreerObservateur /></Exige>} />
              <Route path=":id" element={<Exige permission="observateurs.lire"><FicheObservateur /></Exige>} />
            </Route>
            <Route path="/signalements">
              <Route index element={<Exige permission="signalements.lire"><ListeSignalements /></Exige>} />
              <Route path=":id" element={<Exige permission="signalements.lire"><FicheSignalement /></Exige>} />
            </Route>
            <Route path="/comptes">
              <Route index element={<Exige permission="comptes.gerer"><ListeComptes /></Exige>} />
              <Route path=":id" element={<Exige permission="comptes.gerer"><FicheCompte /></Exige>} />
            </Route>
            <Route path="/mon-compte" element={<MonCompte />} />
            <Route path="*" element={<p className="etat">Page introuvable.</p>} />
          </Route>
          {/* Hors <Authenticated> : un échec de connexion ne doit pas démonter le formulaire. */}
          <Route path="/connexion" element={<Connexion />} />
        </Routes>
      </Refine>
    </BrowserRouter>
  );
}
