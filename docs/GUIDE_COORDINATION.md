# 🛡️ Guide de la coordination : le dashboard Jokkoondiral

*Pour les coordinateurs et coordinatrices des OSC. Langage non technique. Captures réalisées sur un environnement de test, avec des données fictives.*

Le dashboard est l'espace privé de la coordination. Il sert à **enrôler les observateurs**, à **suivre leurs téléphones** et à **vérifier les signalements** avant toute publication. Il s'utilise sur ordinateur comme sur téléphone.

Outils concernés : R5 (registre des observateurs), M1 (vérification), S1 (comptes). Pour l'installation, voir [« Comptes de la coordination »](#comptes-de-la-coordination-pour-ladministrateur) en fin de page.

---

## 1. Se connecter

![Page de connexion](./images/dashboard/01-connexion.png)

Chaque membre de la coordination a **son propre compte** (e-mail + mot de passe), créé par l'administrateur de l'instance. Pas de compte partagé : chaque action est enregistrée avec le nom de son auteur.

- Après **5 mauvais mots de passe**, le compte est bloqué 15 minutes.
- La session dure 12 heures. Sur un ordinateur partagé, cliquer sur **Déconnexion** en partant.
- Mot de passe oublié : demander à l'administrateur de le changer (cela ferme toutes vos sessions ouvertes).

## 2. Le tableau de bord

![Tableau de bord](./images/dashboard/00-accueil.png)

En un coup d'œil :
- les **observateurs actifs** et leurs **téléphones activés** ;
- les **signalements** des dernières 24 heures et au total ;
- l'**état du serveur** (« Tout fonctionne » ou le service en panne) ;
- les **dernières actions** de l'équipe : qui a créé, désactivé ou vérifié quoi, et quand.

## 3. Enrôler un observateur

**Observateurs → + Nouvel observateur.**

1. Indiquer le **bureau ou le lieu de vote**.
2. Choisir la **fin d'accès**, en général la fin du scrutin : après cette date, ses téléphones sont refusés automatiquement.
3. Le téléphone est **facultatif**. S'il est saisi, il est chiffré sur le serveur et n'est plus jamais réaffiché.

Aucun nom n'est demandé : le serveur attribue un **pseudonyme** (ex. `OBS-H4217C`).

![Observateur créé, avec son QR code](./images/dashboard/03-observateur-cree.png)

Le **QR code** s'affiche une fois. L'observateur le scanne avec son téléphone : l'application de signalement s'ouvre et le téléphone est activé.

- Le lien ne sert **qu'une fois** et expire au bout de **48 heures**.
- **Imprimer** produit une fiche avec seulement le QR, le pseudonyme et le bureau, à remettre en main propre.
- **Copier le lien** permet de l'envoyer par un canal sûr. Attention : la première personne qui l'ouvre devient ce téléphone.
- **+ Un autre pour ce bureau** enchaîne les enrôlements.

## 4. Suivre les observateurs

![Liste des observateurs](./images/dashboard/02-observateurs.png)

La liste se filtre par **pseudonyme ou bureau** et par **statut** : actif, désactivé, expiré. Pour chaque observateur : nombre de téléphones activés, « lien en attente » s'il n'a pas encore scanné son QR, dernier envoi, fin d'accès.

Cliquer sur un pseudonyme ouvre sa fiche :

![Fiche d'un observateur](./images/dashboard/04-fiche-observateur.png)

| Situation | Action | Effet |
|---|---|---|
| L'observateur n'a pas pu scanner, ou change de téléphone | **Nouveau lien + QR** | Nouveau lien à usage unique ; l'ancien lien non utilisé ne marche plus |
| **Téléphone perdu ou saisi** | **Révoquer** sur ce téléphone | Ce téléphone est refusé **immédiatement** ; ses autres téléphones continuent |
| L'observateur quitte la mission, ou doute sur sa sécurité | **Désactiver** | **Tous** ses téléphones sont refusés |
| Erreur, ou retour de l'observateur | **Réactiver** (possible avec une nouvelle fin d'accès) | Ses téléphones non révoqués refonctionnent |

Un téléphone refusé ne peut plus rien envoyer ; l'application indique à l'observateur que son accès est coupé.

## 5. Vérifier les signalements

![Liste des signalements](./images/dashboard/05-signalements.png)

Les signalements arrivent tous **« À vérifier »**. La liste se rafraîchit seule toutes les 30 secondes et se filtre par **gravité**, **catégorie** et **statut**. Cliquer sur un numéro de suivi (`JK-…`) ouvre la fiche.

![Fiche d'un signalement vérifié](./images/dashboard/06-signalement-verifie.png)

La fiche réunit tout ce que l'observateur a déclaré : catégorie, gravité, heure, lieu (avec un lien vers la carte), comment il le sait, son niveau de confiance, la description, et le pseudonyme et le bureau de l'observateur.

**Décider :**
- **✓ Vérifié** : l'incident est confirmé. Motif facultatif (ex. « confirmé par un second observateur »).
- **✕ Rejeter** : **motif obligatoire** (doublon, information non confirmée, hors sujet…).
- **Remettre à vérifier** : pour revenir sur une décision.
- **Note interne** (facultative) : visible par la coordination seulement, jamais publiée.

![Rejet avec motif obligatoire](./images/dashboard/07-decision-rejet.png)

Chaque décision s'ajoute à l'**historique** du signalement (qui, quand, motif, note) ; rien n'est jamais effacé. **Seuls les signalements vérifiés sont destinés à la carte publique.**

Les photos annoncées s'affichent pour l'instant sous forme de nombre. Leur consultation arrivera avec le coffre des preuves (M2).

## 6. Sur téléphone

<img src="./images/dashboard/08-mobile-signalement.png" alt="Fiche d'un signalement sur téléphone" width="300">

Toutes les pages s'utilisent sur un smartphone : les tableaux deviennent des cartes, les boutons restent accessibles.

## Bonnes pratiques

- **Un compte par personne**, jamais partagé : le journal dit qui a fait quoi.
- Remettre les **QR en main propre**, ou par un canal chiffré. Ne jamais les publier dans un groupe.
- Fixer la **fin d'accès** à la fin du scrutin : les accès s'éteignent seuls.
- **Révoquer** un téléphone perdu dès qu'on l'apprend : l'effet est immédiat.
- **Motiver chaque rejet** : l'historique sert en cas de contestation.

---

## Comptes de la coordination (pour l'administrateur)

Les comptes sont créés en ligne de commande par l'administrateur technique de l'instance. Il n'y a pas encore d'écran de gestion des comptes (prévu dans S1, #13). Rôles : `admin` et `coordinateur` (mêmes droits pour l'instant). Mot de passe : 12 caractères au moins, saisi au clavier sans s'afficher, jamais en argument.

| Installation | Créer un compte |
|---|---|
| **VPS (docker-compose)** | `docker compose exec -it webhooks node comptes.js ajouter coordination@mon-osc.org --role admin` |
| **Développement (dépôt cloné)** | `pnpm comptes ajouter coordination@mon-osc.org --role admin` |
| **Base fermée sans shell** (ex. Render gratuit) | Premier compte seulement : variables `JK_ADMIN_EMAIL` et `JK_ADMIN_MOT_DE_PASSE` sur le serveur, puis redémarrage. Le compte est créé s'il n'en existe aucun ; **retirer ensuite le mot de passe** de l'environnement. |

Autres commandes, même forme (`node comptes.js …` dans le conteneur, ou `pnpm comptes …`) :

| Commande | Effet |
|---|---|
| `lister` | Comptes, rôle, état, dernière connexion |
| `mot-de-passe <email>` | Nouveau mot de passe ; ferme les sessions ouvertes de ce compte |
| `desactiver <email>` | Refuse ce compte et ferme ses sessions (départ d'un membre) |

Détails techniques : [ADR-0013](./decisions/0013-api-administration-et-comptes.md) · [DEPLOYMENT.md, étape 8](./DEPLOYMENT.md#étape-8--dashboard-de-la-coordination) · [apps/dashboard](../apps/dashboard/README.md).
