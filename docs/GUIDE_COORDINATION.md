# 🛡️ Guide de la coordination : le dashboard Jokkoondiral

*Pour les coordinateurs et coordinatrices des OSC. Langage non technique. Captures réalisées sur un environnement de test, avec des données fictives.*

Le dashboard est l'espace privé de la coordination. Il sert à **enrôler les observateurs**, à **suivre leurs téléphones** et à **vérifier les signalements** avant toute publication. Il s'utilise sur ordinateur comme sur téléphone.

Outils concernés : R5 (registre des observateurs), M1 (vérification), S1 (comptes et rôles). Pour l'installation, voir [« Premier compte et secours »](#premier-compte-et-secours-pour-ladministrateur-technique) en fin de page.

## Qui fait quoi : les rôles

Chaque membre de l'équipe a **son propre compte** et **un rôle** :

| Rôle | Ce qu'il peut faire |
|---|---|
| **Super admin** (un seul) | Tout, et lui seul crée les comptes, attribue les rôles, désactive ou réinitialise un compte. Il peut transmettre ce rôle à quelqu'un d'autre. |
| **Coordinateur** | Enrôle et gère les observateurs ; vérifie les signalements ; voit les dernières actions de l'équipe. |
| **Modérateur** | Vérifie ou rejette les signalements. **Ne voit pas** le registre des observateurs (bureaux, téléphones). |
| **Lecteur** | Consulte les signalements, sans rien modifier (partenaire, bailleur…). |

Le menu ne montre que ce que votre rôle permet ; le serveur refuse de toute façon le reste. Modérateurs et lecteurs voient le pseudonyme de l'observateur dans un signalement, jamais son bureau ni son téléphone : c'est une protection contre les pressions et l'intimidation.

---

## 1. Se connecter

![Page de connexion](./images/dashboard/01-connexion.png)

Votre compte (e-mail + mot de passe) est créé par le **super admin**, qui vous transmet un **mot de passe temporaire**. Pas de compte partagé : chaque action est enregistrée avec le nom de son auteur.

- **Première connexion** : le dashboard ouvre **Mon compte** et vous demande de choisir votre propre mot de passe (12 caractères au moins). Rien d'autre n'est accessible avant.
- Après **5 mauvais mots de passe**, le compte est bloqué 15 minutes.
- La session dure 12 heures. Sur un ordinateur partagé, cliquer sur **Déconnexion** en partant.
- Changer son mot de passe à tout moment : cliquer sur son e-mail en haut à droite (**Mon compte**).
- Mot de passe oublié : demander au super admin un nouveau mot de passe temporaire.

![Mot de passe temporaire à changer à la première connexion](./images/dashboard/11-mot-de-passe-impose.png)

## 2. Le tableau de bord

![Tableau de bord](./images/dashboard/00-accueil.png)

En un coup d'œil :
- les **observateurs actifs** et leurs **téléphones activés** ;
- les **signalements** des dernières 24 heures et au total ;
- l'**état du serveur** (« Tout fonctionne » ou le service en panne) ;
- les **dernières actions** de l'équipe : qui a créé, désactivé ou vérifié quoi, et quand.

Selon le rôle, l'accueil est plus court : un lecteur ne voit que les signalements et l'état du serveur.

<img src="./images/dashboard/12-accueil-lecteur.png" alt="Accueil d'un lecteur" width="640">

## 3. Enrôler un observateur

*Super admin et coordinateurs.*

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

*Super admin, coordinateurs et modérateurs décident ; les lecteurs consultent.*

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

## 6. Gérer les comptes de l'équipe (super admin)

**Comptes** (menu visible du super admin seulement).

![Comptes de l'équipe](./images/dashboard/09-comptes.png)

- **Créer un compte** : e-mail et rôle. Un **mot de passe temporaire** s'affiche **une seule fois** : le transmettre de vive voix ou par un canal sûr. La personne le changera à sa première connexion.
- La liste montre le rôle, l'état (actif, désactivé, mot de passe temporaire) et la dernière connexion.

Cliquer sur un e-mail ouvre la fiche du compte :

![Fiche d'un compte](./images/dashboard/10-fiche-compte.png)

| Situation | Action | Effet |
|---|---|---|
| Nouvelle mission, changement d'équipe | **Changer le rôle** | Effet immédiat ; la personne est déconnectée et se reconnecte avec ses nouveaux droits |
| Mot de passe oublié | **Réinitialiser le mot de passe** | Nouveau mot de passe temporaire affiché une fois ; l'ancien ne marche plus |
| Départ d'un membre, doute sur un compte | **Désactiver** | Connexion refusée, sessions fermées ; **Réactiver** pour annuler |
| Le super admin passe la main | **Transférer le rôle de super admin à ce compte** (avec votre mot de passe) | La personne devient le seul super admin ; vous devenez coordinateur et êtes déconnecté |

Il y a **toujours un seul super admin**. Il ne peut ni se désactiver ni changer son propre rôle : il transfère d'abord ce rôle.

## 7. Sur téléphone

<img src="./images/dashboard/08-mobile-signalement.png" alt="Fiche d'un signalement sur téléphone" width="300">

Toutes les pages s'utilisent sur un smartphone : les tableaux deviennent des cartes, les boutons restent accessibles.

## Bonnes pratiques

- **Un compte par personne**, jamais partagé : le journal dit qui a fait quoi.
- **Le rôle le plus limité qui suffit** : lecteur pour un partenaire, modérateur pour un fact-checkeur.
- **Désactiver** le compte d'un membre qui quitte l'équipe le jour même.
- Remettre les **QR en main propre**, ou par un canal chiffré. Ne jamais les publier dans un groupe.
- Fixer la **fin d'accès** à la fin du scrutin : les accès s'éteignent seuls.
- **Révoquer** un téléphone perdu dès qu'on l'apprend : l'effet est immédiat.
- **Motiver chaque rejet** : l'historique sert en cas de contestation.

---

## Premier compte et secours (pour l'administrateur technique)

Seul le **premier compte, le super admin**, se crée sur le serveur. Ensuite, le super admin gère tous les comptes depuis le dashboard (section 6). Mot de passe : 12 caractères au moins, saisi au clavier sans s'afficher, jamais en argument.

| Installation | Créer le super admin |
|---|---|
| **VPS (docker-compose)** | `docker compose exec -it webhooks node comptes.js ajouter coordination@mon-osc.org --role admin` |
| **Développement (dépôt cloné)** | `pnpm comptes ajouter coordination@mon-osc.org --role admin` |
| **Base fermée sans shell** (ex. Render gratuit) | Variables `JK_ADMIN_EMAIL` et `JK_ADMIN_MOT_DE_PASSE` sur le serveur, puis redémarrage : le compte est créé s'il n'en existe aucun. **Retirer ensuite le mot de passe** de l'environnement. |

Un second super admin est refusé, par le dashboard, par la commande et par la base de données elle-même.

**Secours** (super admin parti, mot de passe perdu) : sur le serveur, `node comptes.js admin <email>` (ou `pnpm comptes admin <email>`) donne le rôle de super admin à ce compte ; l'ancien devient coordinateur. C'est le seul moyen hors dashboard, réservé à qui a accès au serveur.

Autres commandes, même forme :

| Commande | Effet |
|---|---|
| `lister` | Comptes, rôle, état, dernière connexion |
| `ajouter <email> --role coordinateur\|moderateur\|lecteur` | Compte créé avec un mot de passe à changer à la connexion (plus simple : depuis le dashboard) |
| `mot-de-passe <email>` | Nouveau mot de passe ; ferme les sessions ouvertes de ce compte |
| `desactiver <email>` | Refuse ce compte et ferme ses sessions |

Détails techniques : [ADR-0013](./decisions/0013-api-administration-et-comptes.md) · [ADR-0014](./decisions/0014-roles-et-super-admin.md) · [DEPLOYMENT.md, étape 8](./DEPLOYMENT.md#étape-8--dashboard-de-la-coordination) · [apps/dashboard](../apps/dashboard/README.md).
