# 🛡️ Dashboard Jokkoondiral (Refine v5 + React)

**Rôle :** espace privé de la coordination. Version lite (issue #24) : gérer les observateurs et leurs téléphones, voir les signalements reçus, vérifier l'état du serveur.

**Architecture :** le dashboard n'a **aucun jeton** et ne parle à aucune base. Il appelle l'API d'administration de `apps/webhooks` (`/webhooks/api/admin/*`) **sur sa propre adresse** (relais Vite en développement, Netlify ou le reverse proxy en ligne). La session est un cookie `HttpOnly; Secure; SameSite=Strict` posé par le serveur. Décision : [ADR-0013](../../docs/decisions/0013-api-administration-et-comptes.md).

## 🧰 Outils hébergés

| Code | Outil | Phase | État |
|---|---|---|---|
| [R5](../../docs/outils/reception.md#r5) | Registre des observateurs | MVP | ✅ liste, création + QR, nouveau lien, désactiver, réactiver, révoquer un téléphone |
| [S1](../../docs/outils/socles.md#s1) | Identité, rôles, double authentification | MVP | 🟡 comptes, super admin unique, rôles coordinateur / modérateur / lecteur, page Comptes et Mon compte, journal ; reste 2FA (#30) |
| [M1](../../docs/outils/verification.md#m1) | File de modération | MVP | 🟡 liste, fiche, vérifié / rejeté avec motif et historique ; reste complément demandé, prise en charge |
| [D2](../../docs/outils/diffusion.md#d2) | Carte interne temps réel | MVP | à créer |
| [C4](../../docs/outils/collecte.md#c4) | Saisie des appels par un opérateur | V1 | à créer |
| [A1](../../docs/outils/analyse.md#a1) | Tableau de bord statistiques | V1 | à créer |
| [M5](../../docs/outils/verification.md#m5) | Recoupement et doublons | V1 | à créer |
| [M6](../../docs/outils/verification.md#m6) | Veille désinformation | V2 | à créer |

## 🚀 Démarrage

Il faut PostgreSQL (`pnpm dev:infra`) et le serveur de réception avec un registre PostgreSQL (`IDENTIFICATION=appareils`, `JK_SECRET`, voir `.env.example`).

```bash
# 1. Créer le super admin (mot de passe saisi au clavier, 12 caractères au moins) ;
#    il crée ensuite les autres comptes depuis le dashboard (menu Comptes)
pnpm comptes ajouter coordination@exemple.org --role admin

# 2. Lancer le serveur puis le dashboard
pnpm dev:webhooks
pnpm dev:dashboard          # http://localhost:5173
```

Le relais de développement envoie `/webhooks/*` vers `http://localhost:3000` (autre adresse : `WEBHOOKS_URL=…`).

Autres commandes : `pnpm comptes admin <email>` (secours : transférer le rôle de super admin), `pnpm comptes lister`, `pnpm comptes mot-de-passe <email>`, `pnpm comptes desactiver <email>` (ferment les sessions ouvertes).

En production (image Docker du serveur) : `docker compose exec -it webhooks node comptes.js <commande>`. Guide pour l'équipe, avec captures : [docs/GUIDE_COORDINATION.md](../../docs/GUIDE_COORDINATION.md).

## 🌍 Mise en ligne

- **VPS (docker compose)** : servi sous `/dashboard/` ([`docker/Dockerfile.dashboard`](../../docker/Dockerfile.dashboard), `JK_BASE=/dashboard/`).
- **Netlify** : site distinct, *Base directory* = `apps/dashboard`, configuration dans [`netlify.toml`](./netlify.toml). Pas à pas : [TESTER_EN_LIGNE.md](../../docs/TESTER_EN_LIGNE.md#4-bis-gérer-les-observateurs-depuis-le-dashboard).
- **Site statique Render** : deux règles *Rewrite* (voir [TESTER_EN_LIGNE.md](../../docs/TESTER_EN_LIGNE.md#4-bis-gérer-les-observateurs-depuis-le-dashboard)).
- **Premier compte sans accès à la base** : `JK_ADMIN_EMAIL` + `JK_ADMIN_MOT_DE_PASSE(_FILE)` côté serveur, puis retirer le mot de passe.

## 🏗️ Structure

```
src/
├── App.tsx                 → <Refine> : ressources, routes, garde d'authentification
├── providers/
│   ├── dataProvider.ts     → getList / getOne / create / custom sur /api/admin
│   └── authProvider.ts     → connexion, session, déconnexion
├── features/               → une page par écran (accueil, connexion, observateurs, signalements)
├── components/             → Layout, QrLien (QR généré localement), petits composants
└── lib/                    → appels HTTP, formats de date, libellés du protocole
```

**Règles :**

- Hooks Refine pour les données (`useTable`, `useOne`, `useCreate`, `useCustomMutation`). En v5 : `useTable` renvoie `tableQuery` et `result`, `useOne` renvoie `query` et `result` ; pendant le chargement, `useCustom(...).result.data` vaut `{}`.
- Aucune bibliothèque d'interface : CSS de la charte dans `src/index.css` (5 verts, Helvetica), utilisable sur téléphone.
- Libellés des catégories et gravités lus dans `packages/protocole/protocoles/incident-electoral.json` : ne pas les recopier.
- Une nouvelle ressource = une route dans `apps/webhooks/src/admin/routes.ts` (avec test) + une entrée dans `resources` + une page.
- Droits : `useDroits()` et `<Exige permission>` (`src/lib/droits.tsx`) masquent ce que le rôle ne permet pas ; la matrice est dans `packages/shared/src/roles.ts` et le serveur l'applique (403). Une page ou un bouton nouveau = sa permission.
- Jamais de nom ni de numéro d'observateur à l'écran ; télémétrie Refine désactivée.

## 🎯 Prochaines issues

- `[S1]` Double authentification (#30)
- `[R5]` QR imprimables en lot par bureau, import CSV depuis l'écran
- `[D2]` Carte interne à côté de la liste des signalements
