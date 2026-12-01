# ADR-0013 — API d'administration dans apps/webhooks et comptes de la coordination

- **Statut :** acceptée
- **Outils concernés :** R5, S1, M1
- **Date :** 2026-12-01
- **Modifie :** [ADR-0002](./0002-couche-acces-donnees.md) (tranche la lecture par le dashboard)
- **Suivi :** issue #24
- **Modifiée par :** [ADR-0014](./0014-roles-et-super-admin.md) (rôles distincts, super admin unique, comptes gérés depuis le dashboard)

## Contexte

La coordination n'avait aucun écran pour gérer les observateurs (R5). Enrôler ou désactiver passait par un `curl` sur `POST /api/collect/observateurs/lien` avec le secret partagé `JK_WEBHOOK_SECRET` : quiconque le possède a tous les droits sur le registre, sans trace de qui agit. NocoDB, l'autre voie, est devenu optionnel ([ADR-0012](./0012-postgresql-stockage-par-defaut.md)). Le squelette du dashboard (Refine v4) appelait NocoDB directement avec un jeton dans le navigateur, ce qu'interdit l'ADR-0002 tant que la lecture n'est pas tranchée.

## Options

1. Nouvelle app `apps/api` devant PostgreSQL (recommandation initiale de l'ADR-0002).
2. Routes d'administration dans `apps/webhooks`, qui détient déjà le stockage, l'identité des observateurs et les migrations.
3. Dashboard branché sur l'API et l'authentification de NocoDB.

Pour l'accès : secret partagé saisi à la connexion, comptes NocoDB, ou comptes propres en PostgreSQL.

## Recommandation

Option 2 avec des comptes propres en PostgreSQL : aucune app de plus à déployer pendant le sprint, le même code d'identité sert la PWA et le dashboard, et la logique métier reste en un seul endroit. Le découpage en `apps/api` reste possible plus tard sans changer le dashboard (même contrat HTTP).

## Conséquences

- `apps/webhooks` expose `/api/admin/*` : connexion, santé, résumé, journal, observateurs (liste, fiche, création, nouveau lien, désactivation, réactivation, révocation d'un téléphone), signalements en lecture seule.
- Comptes (`infra/postgres/05-comptes.sql`) : mot de passe haché par scrypt, session par cookie `HttpOnly; Secure; SameSite=Strict` dont seule l'empreinte SHA-256 est en base (12 h), en-tête `X-Requested-With` exigé pour toute écriture, 5 essais par compte puis blocage 15 min. Rôles `admin` et `coordinateur`, mêmes droits pour l'instant.
- Chaque action d'écriture est tracée dans `journal_admin` (qui, quoi, quand ; jamais de numéro ni de nom).
- Le dashboard est servi sur la même origine que l'API (relais `/webhooks/*` de Netlify ou du reverse proxy) : aucun jeton dans le navigateur, pas de CORS.
- Requiert PostgreSQL. Avec le registre NocoDB, la gestion des observateurs répond 501 et se fait dans NocoDB.
- Création des comptes : `pnpm comptes`, ou au premier démarrage par `JK_ADMIN_EMAIL` + `JK_ADMIN_MOT_DE_PASSE(_FILE)` quand la base n'est pas joignable de l'extérieur.
- Le rôle `jk_collecte` reçoit les droits correspondants (`infra/postgres/roles/jk_collecte.sql`, à rejouer après la migration).
- `JK_WEBHOOK_SECRET` reste pour le webhook NocoDB et les scripts ; il n'est plus nécessaire pour la gestion courante.
- Restent à faire (S1) : double authentification, rôles distincts (modérateur, lecteur), gestion des comptes depuis l'écran.

## Décision

Option 2 avec comptes PostgreSQL et dashboard Refine v5 sans bibliothèque d'interface, retenue le 2026-12-01 par le Tech Lead.
