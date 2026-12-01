# ADR-0014 — Rôles du dashboard et super admin unique

- **Statut :** acceptée
- **Outils concernés :** S1, R5, M1
- **Date :** 2026-12-01
- **Modifie :** [ADR-0013](./0013-api-administration-et-comptes.md) (rôles `admin` et `coordinateur` aux mêmes droits, comptes créés seulement en ligne de commande)
- **Suivi :** issue #29 (parent #13) ; double authentification : #30

## Contexte

Après #25 et #27, tout compte du dashboard avait tous les droits, et aucun compte ne se gérait depuis l'écran. Sur un hébergement sans shell (Render gratuit), on ne pouvait pas ajouter de deuxième compte. La consultation demande un espace sécurisé (piratage cité par 22 OSC) et protège les observateurs, dont le registre (bureaux, téléphones) expose à l'intimidation (34 OSC).

## Options

1. Tous les comptes égaux, gestion par la ligne de commande.
2. Plusieurs administrateurs pouvant créer des comptes.
3. **Un seul super admin actif, transférable**, seul à gérer les comptes ; rôles limités sous lui.

## Recommandation

Option 3 : une seule personne responsable des accès, sans point de blocage (transfert possible, secours par la ligne de commande du serveur).

## Conséquences

- Rôles et droits, source unique `packages/shared/src/roles.ts`, appliqués par le serveur (403) et reflétés par le dashboard :

  | Permission | admin | coordinateur | moderateur | lecteur |
  |---|---|---|---|---|
  | `comptes.gerer` | ✅ | | | |
  | `observateurs.lire` / `observateurs.gerer` | ✅ | ✅ | | |
  | `signalements.lire` | ✅ | ✅ | ✅ | ✅ |
  | `signalements.decider` | ✅ | ✅ | ✅ | |
  | `journal.lire` | ✅ | ✅ | | |

- Modérateur et lecteur ne voient pas le registre des observateurs : dans un signalement, ils voient le pseudonyme, ni le bureau ni le téléphone.
- **Un seul admin actif garanti par la base** (`infra/postgres/07-roles.sql`, contrainte d'exclusion différée) : même une requête SQL directe ne peut en créer un second. Le transfert se fait en une requête ; il exige le mot de passe de l'admin actuel, qui devient coordinateur. Une installation qui avait plusieurs admins garde le plus ancien.
- Comptes créés ou réinitialisés par le super admin : mot de passe temporaire affiché une fois, à changer avant toute autre action (`doit_changer_mdp`).
- Changer un rôle, désactiver ou réinitialiser ferme les sessions du compte visé. Le super admin ne peut ni se désactiver ni changer son propre rôle.
- Toutes ces actions sont tracées dans `journal_admin`.
- Secours en cas de perte d'accès du super admin : `node comptes.js admin <email>` sur le serveur (seul moyen hors dashboard).
- `UserRole` de `packages/shared` (`moderator`, `observer`, `viewer`), jamais utilisé, est remplacé : un observateur n'est pas un compte mais un téléphone ([ADR-0011](./0011-acces-aux-donnees-et-identite.md)).
- Double authentification reportée (#30).

## Décision

Option 3, avec les rôles coordinateur, modérateur et lecteur, retenue le 2026-12-01 par le Tech Lead.
