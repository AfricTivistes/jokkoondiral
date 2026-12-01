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
import { authProvider } from './providers/authProvider';
import { dataProvider } from './providers/dataProvider';

const resources = [
  { name: 'observateurs', list: '/observateurs', create: '/observateurs/nouveau', show: '/observateurs/:id', meta: { label: 'Observateurs' } },
  { name: 'signalements', list: '/signalements', show: '/signalements/:id', meta: { label: 'Signalements' } },
];

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Refine
        routerProvider={routerProvider}
        dataProvider={dataProvider}
        authProvider={authProvider}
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
              <Route index element={<ListeObservateurs />} />
              <Route path="nouveau" element={<CreerObservateur />} />
              <Route path=":id" element={<FicheObservateur />} />
            </Route>
            <Route path="/signalements">
              <Route index element={<ListeSignalements />} />
              <Route path=":id" element={<FicheSignalement />} />
            </Route>
            <Route path="*" element={<p className="etat">Page introuvable.</p>} />
          </Route>
          {/* Hors <Authenticated> : un échec de connexion ne doit pas démonter le formulaire. */}
          <Route path="/connexion" element={<Connexion />} />
        </Routes>
      </Refine>
    </BrowserRouter>
  );
}
