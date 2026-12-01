# ADR-0012 — PostgreSQL devient le stockage par défaut

- **Statut :** acceptée
- **Outils concernés :** S3, R5, C1, M2
- **Date :** 2026-12-01
- **Modifie :** [ADR-0011](./0011-acces-aux-donnees-et-identite.md), point 1 (adaptateur par défaut)

## Contexte

L'ADR-0011 a rendu le stockage interchangeable (`nocodb`, `postgres`, `kobo`) et a fait de NocoDB le dépôt par défaut. Depuis :

- l'environnement de test en ligne et le travail en cours tournent sur **PostgreSQL** ; le passage par NocoDB n'a pas été testé en ligne (reporté) ;
- les garanties fortes vivent dans PostgreSQL : rôle `jk_collecte` sans droit de modification ni de suppression, migrations au démarrage (`MIGRER_AU_DEMARRAGE`), et pour le coffre des preuves (M2, issue #8) une table `evidences` **scellée par déclencheur**. Avec NocoDB sur une autre base (NocoDB cloud), ces garanties disparaissent sans avertissement ;
- un défaut NocoDB oblige chaque OSC à créer des tables à la main dans NocoDB avant que la collecte fonctionne.

## Options

1. Garder NocoDB par défaut.
2. PostgreSQL par défaut ; NocoDB et Kobo restent des options.
3. Aucun défaut : `STOCKAGE_SIGNALEMENTS` obligatoire.

## Recommandation

Option 2 : le défaut doit être la configuration testée et la plus protectrice, sans étape manuelle.

## Conséquences

- `STOCKAGE_SIGNALEMENTS` vide = `postgres`. `REGISTRE_OBSERVATEURS` et `STOCKAGE_PREUVES` suivent ce défaut (ils reprennent le dépôt principal).
- Le serveur demande alors `DATABASE_URL`. Avec `docker-compose.yml`, la base du compose est utilisée par défaut (réseau interne) ; en production, le rôle `jk_collecte` reste recommandé.
- **Mise à jour d'une installation existante sur NocoDB :** renseigner `STOCKAGE_SIGNALEMENTS=nocodb` dans `.env` pour garder le comportement actuel.
- NocoDB reste l'outil d'administration (vue tableur) et une option de stockage ; aucun code NocoDB n'est retiré. Le dashboard ne change pas ; NocoDB reste dans `docker-compose.yml`.

## Décision

Option 2, retenue le 2026-12-01 par le Tech Lead.
