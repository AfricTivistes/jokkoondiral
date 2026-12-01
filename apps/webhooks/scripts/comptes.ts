// Comptes de la coordination pour le dashboard (outils S1, R5).
// Lit la même configuration que le serveur (.env à la racine du dépôt) : il faut une base PostgreSQL.
//
//   pnpm comptes ajouter coordination@mon-osc.org [--role admin|coordinateur|moderateur|lecteur]
//   pnpm comptes admin coordination@mon-osc.org            transfère le rôle de super admin (secours : perte d'accès)
//   pnpm comptes mot-de-passe coordination@mon-osc.org     nouveau mot de passe (ferme ses sessions)
//   pnpm comptes desactiver coordination@mon-osc.org       refuse ce compte, ferme ses sessions
//   pnpm comptes lister
//
// Un seul super admin (ADR-0014) : il gère ensuite les comptes depuis le dashboard.
// Les comptes créés ici pour quelqu'un d'autre doivent changer leur mot de passe à la connexion.
//
// Le mot de passe est saisi au clavier (masqué) ou lu sur l'entrée standard : jamais en argument,
// pour qu'il n'apparaisse ni dans l'historique du terminal ni dans la liste des processus.

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Comptes, LONGUEUR_MIN_MDP, ROLES, type Role } from '../src/admin/comptes';
import { configurerStockage } from '../src/stockage';
import { migrer } from '../src/stockage/migrations';

const racine = resolve(__dirname, '../../..');
if (existsSync(join(racine, '.env'))) process.loadEnvFile(join(racine, '.env'));

const [commande, ...args] = process.argv.slice(2).filter((a) => a !== '--');
const option = (nom: string) => {
  const i = args.indexOf(`--${nom}`);
  return i >= 0 ? args[i + 1] : undefined;
};

/** Lit le mot de passe sans l'afficher (terminal) ou depuis l'entrée standard (script). */
async function lireMdp(invite: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    let tout = '';
    for await (const morceau of stdin) tout += morceau;
    return tout.split(/\r?\n/)[0];
  }
  process.stdout.write(invite);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((ok, ko) => {
    let mdp = '';
    const lire = (c: string) => {
      for (const ch of c) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', lire);
          process.stdout.write('\n');
          return ok(mdp);
        }
        if (ch === '\u0003') return ko(new Error('annulé'));
        if (ch === '\u007f') mdp = mdp.slice(0, -1);
        else mdp += ch;
      }
    };
    stdin.on('data', lire);
  });
}

async function nouveauMdp(): Promise<string> {
  const mdp = await lireMdp(`Mot de passe (${LONGUEUR_MIN_MDP} caractères au moins) : `);
  if (process.stdin.isTTY && (await lireMdp('Confirmer : ')) !== mdp) throw new Error('Les deux saisies diffèrent');
  return mdp;
}

async function principal() {
  const { base } = await configurerStockage(process.env);
  if (!base) throw new Error('Aucune base PostgreSQL configurée (DATABASE_URL, STOCKAGE_SIGNALEMENTS=postgres)');
  await migrer(base);
  const comptes = new Comptes(base);
  const email = args[0];

  switch (commande) {
    case 'ajouter': {
      if (!email) throw new Error(`Usage : pnpm comptes ajouter <email> [--role ${ROLES.join('|')}]`);
      const role = (option('role') || 'coordinateur') as Role;
      if (!ROLES.includes(role)) throw new Error(`Rôle inconnu : ${role} (${ROLES.join(', ')})`);
      const c = await comptes.creer(email, await nouveauMdp(), role, { temporaire: role !== 'admin' });
      console.log(`Compte créé : ${c.email} (${c.role})${c.doit_changer_mdp ? ' — mot de passe à changer à la première connexion' : ''}`);
      break;
    }
    case 'admin': {
      const c = email ? await comptes.parEmail(email) : null;
      if (!c) throw new Error(`Compte inconnu : ${email}`);
      if (!c.actif) await comptes.definirActif(c.id, true);
      const { ancien } = await comptes.transfererAdmin(c.id);
      await comptes.journaliser(null, 'compte.transferer_admin', `${c.email} (commande serveur)`);
      console.log(`${c.email} est maintenant le super admin${ancien && ancien.id !== c.id ? ` ; ${ancien.email} devient coordinateur` : ''}.`);
      break;
    }
    case 'mot-de-passe': {
      if (!email || !(await comptes.changerMdp(email, await nouveauMdp()))) throw new Error(`Compte inconnu : ${email}`);
      console.log(`Mot de passe changé pour ${email} ; ses sessions ouvertes sont fermées.`);
      break;
    }
    case 'desactiver': {
      if (!email || !(await comptes.desactiver(email))) throw new Error(`Compte inconnu : ${email}`);
      console.log(`${email} désactivé ; ses sessions ouvertes sont fermées.`);
      break;
    }
    case 'lister': {
      for (const c of await comptes.lister()) console.log(`${c.email}\t${c.role}\t${c.actif ? 'actif' : 'désactivé'}\t${c.derniere_connexion ?? 'jamais connecté'}`);
      break;
    }
    default:
      console.log(`Commandes : ajouter <email> [--role ${ROLES.join('|')}] | admin <email> | mot-de-passe <email> | desactiver <email> | lister`);
      process.exitCode = 1;
  }
}

principal().then(() => process.exit()).catch((e) => {
  console.error(`Erreur : ${(e as Error).message}`);
  process.exit(1);
});
