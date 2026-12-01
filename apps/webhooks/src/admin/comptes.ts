// Comptes de la coordination pour le dashboard (outils S1, R5).
//
// - Mots de passe hachés avec scrypt (node:crypto, aucune dépendance), comparés en temps constant.
// - Session : jeton aléatoire de 256 bits dans un cookie httpOnly ; la base n'en garde que le SHA-256.
// - Journal : chaque action d'écriture est tracée (qui, quoi, quand), sans numéro ni nom.
// - Rôles (ADR-0014) : un seul super admin actif (garanti en base par 07-roles.sql), transférable.

import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { estRole, ROLES, type Role } from '@jokkoondiral/shared';
import type { Requeteur } from '../stockage/postgres';

export { ROLES, type Role };

export interface Compte {
  id: string;
  email: string;
  role: Role;
  actif: boolean;
  /** Mot de passe temporaire : à changer avant toute autre action. */
  doit_changer_mdp: boolean;
}

/** Erreur métier lisible (code renvoyé tel quel par l'API). */
export class RefusCompte extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

// Alphabet sans caractères ambigus (0/O, 1/l/I) : le mot de passe temporaire se dicte au téléphone.
const ALPHABET_MDP = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
export function mdpTemporaire(longueur = 16): string {
  const b = randomBytes(longueur);
  return [...b].map((x) => ALPHABET_MDP[x % ALPHABET_MDP.length]).join('');
}

const scrypt = (mdp: string, sel: Buffer, longueur: number, o: ScryptOptions) =>
  new Promise<Buffer>((ok, ko) => scryptCb(mdp, sel, longueur, o, (e, k) => (e ? ko(e) : ok(k))));

const PARAMS = { N: 16384, r: 8, p: 1 };
export const LONGUEUR_MIN_MDP = 12;
export const DUREE_SESSION_MS = 12 * 3600 * 1000;
const FORMAT_JETON = /^[A-Za-z0-9_-]{43}$/;

export async function hacher(mdp: string): Promise<string> {
  const sel = randomBytes(16);
  const k = await scrypt(mdp, sel, 64, PARAMS);
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${sel.toString('base64url')}$${k.toString('base64url')}`;
}

export async function verifierMdp(mdp: string, hash: string): Promise<boolean> {
  const [algo, N, r, p, sel, attendu] = hash.split('$');
  if (algo !== 'scrypt' || !attendu) return false;
  const a = Buffer.from(attendu, 'base64url');
  const k = await scrypt(mdp, Buffer.from(sel, 'base64url'), a.length, { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(a, k);
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const normaliser = (email: string) => email.trim().toLowerCase();
const versCompte = (r: Record<string, unknown>): Compte => ({
  id: String(r.id),
  email: String(r.email),
  role: r.role as Role,
  actif: Boolean(r.actif),
  doit_changer_mdp: Boolean(r.doit_changer_mdp),
});
const COLONNES = 'id, email, role, actif, doit_changer_mdp';
const verifierMdpNeuf = (mdp: string) => {
  if (mdp.length < LONGUEUR_MIN_MDP) throw new RefusCompte('mot_de_passe_court', `Mot de passe trop court (${LONGUEUR_MIN_MDP} caractères au moins)`);
  if (mdp.length > 256) throw new RefusCompte('mot_de_passe_long', 'Mot de passe trop long');
};

// Hachage factice : une connexion avec un e-mail inconnu prend le même temps qu'avec un mauvais mot de passe.
let hashFactice: Promise<string> | null = null;

export class Comptes {
  constructor(private db: Requeteur, private maintenant: () => number = Date.now) {}

  private get iso() {
    return new Date(this.maintenant()).toISOString();
  }

  async nombre(): Promise<number> {
    const { rows } = await this.db.query<{ n: string }>('SELECT COUNT(*) AS n FROM comptes');
    return Number(rows[0].n);
  }

  async adminActif(): Promise<Compte | null> {
    const { rows } = await this.db.query(`SELECT ${COLONNES} FROM comptes WHERE role = 'admin' AND actif LIMIT 1`);
    return rows[0] ? versCompte(rows[0]) : null;
  }

  async parId(id: string): Promise<Compte | null> {
    if (!/^[0-9a-f-]{36}$/.test(id)) return null;
    const { rows } = await this.db.query(`SELECT ${COLONNES} FROM comptes WHERE id = $1`, [id]);
    return rows[0] ? versCompte(rows[0]) : null;
  }

  /** Crée un compte. Un seul super admin : `admin` est refusé s'il en existe déjà un actif. */
  async creer(email: string, mdp: string, role: Role = 'coordinateur', o: { temporaire?: boolean } = {}): Promise<Compte> {
    const e = normaliser(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 255) throw new RefusCompte('email', 'Adresse e-mail invalide');
    verifierMdpNeuf(mdp);
    if (!estRole(role)) throw new RefusCompte('role', `Rôle inconnu : ${role} (${ROLES.join(', ')})`);
    if (role === 'admin' && (await this.adminActif())) throw new RefusCompte('admin_existe', 'Il existe déjà un super admin : transférer le rôle plutôt qu\'en créer un second');
    const { rows } = await this.db.query('SELECT 1 FROM comptes WHERE email = $1', [e]);
    if (rows[0]) throw new RefusCompte('email_existe', 'Un compte existe déjà avec cette adresse');
    const compte: Compte = { id: randomUUID(), email: e, role, actif: true, doit_changer_mdp: Boolean(o.temporaire) };
    await this.db.query('INSERT INTO comptes (id, email, hash_mdp, role, doit_changer_mdp) VALUES ($1, $2, $3, $4, $5)', [compte.id, e, await hacher(mdp), role, compte.doit_changer_mdp]);
    return compte;
  }

  private async fermerSessionsDe(compteId: string) {
    await this.db.query('DELETE FROM sessions WHERE compte_id = $1', [compteId]);
  }

  /** Change le rôle d'un compte (jamais vers ou depuis `admin` : voir transfererAdmin). Ferme ses sessions. */
  async changerRole(id: string, role: Role): Promise<Compte> {
    if (!estRole(role) || role === 'admin') throw new RefusCompte('role', 'Rôle invalide : le super admin se transfère, il ne s\'attribue pas');
    const c = await this.parId(id);
    if (!c) throw new RefusCompte('compte_inconnu', 'Compte introuvable');
    if (c.role === 'admin') throw new RefusCompte('compte_admin', 'Le super admin change de rôle seulement en transférant ce rôle');
    await this.db.query('UPDATE comptes SET role = $2 WHERE id = $1', [id, role]);
    await this.fermerSessionsDe(id);
    return { ...c, role };
  }

  async definirActif(id: string, actif: boolean): Promise<Compte> {
    const c = await this.parId(id);
    if (!c) throw new RefusCompte('compte_inconnu', 'Compte introuvable');
    if (c.role === 'admin' && !actif) throw new RefusCompte('compte_admin', 'Le super admin ne peut pas être désactivé : transférer d\'abord le rôle');
    await this.db.query('UPDATE comptes SET actif = $2 WHERE id = $1', [id, actif]);
    if (!actif) await this.fermerSessionsDe(id);
    return { ...c, actif };
  }

  /** Nouveau mot de passe temporaire (renvoyé une seule fois), à changer à la prochaine connexion. */
  async reinitialiserMdp(id: string): Promise<string> {
    const c = await this.parId(id);
    if (!c) throw new RefusCompte('compte_inconnu', 'Compte introuvable');
    const mdp = mdpTemporaire();
    await this.db.query('UPDATE comptes SET hash_mdp = $2, doit_changer_mdp = true WHERE id = $1', [id, await hacher(mdp)]);
    await this.fermerSessionsDe(id);
    return mdp;
  }

  /** Vérifie le mot de passe d'un compte actif (confirmation d'une action sensible). */
  async verifierMdpDe(id: string, mdp: unknown): Promise<boolean> {
    if (typeof mdp !== 'string' || mdp.length > 256) return false;
    const { rows } = await this.db.query('SELECT hash_mdp FROM comptes WHERE id = $1 AND actif', [id]);
    return Boolean(rows[0]) && (await verifierMdp(mdp, String(rows[0].hash_mdp)));
  }

  /** Le compte change son propre mot de passe (l'ancien est exigé). Lève l'obligation de changement. */
  async changerMonMdp(id: string, ancien: unknown, nouveau: unknown): Promise<void> {
    if (typeof ancien !== 'string' || typeof nouveau !== 'string') throw new RefusCompte('mot_de_passe', 'Mot de passe manquant');
    verifierMdpNeuf(nouveau);
    if (ancien === nouveau) throw new RefusCompte('mot_de_passe_identique', 'Choisir un mot de passe différent de l\'actuel');
    const { rows } = await this.db.query('SELECT hash_mdp FROM comptes WHERE id = $1 AND actif', [id]);
    if (!rows[0] || !(await verifierMdp(ancien, String(rows[0].hash_mdp)))) throw new RefusCompte('identifiants', 'Mot de passe actuel incorrect');
    await this.db.query('UPDATE comptes SET hash_mdp = $2, doit_changer_mdp = false WHERE id = $1', [id, await hacher(nouveau)]);
  }

  /**
   * Transfère le rôle de super admin à un compte actif ; l'ancien admin devient coordinateur.
   * Une seule requête : la contrainte « un seul admin actif » est vérifiée à la fin (07-roles.sql).
   */
  async transfererAdmin(versId: string): Promise<{ ancien: Compte | null; nouveau: Compte }> {
    const nouveau = await this.parId(versId);
    if (!nouveau || !nouveau.actif) throw new RefusCompte('compte_inconnu', 'Compte introuvable ou désactivé');
    const ancien = await this.adminActif();
    if (ancien?.id === nouveau.id) return { ancien, nouveau };
    await this.db.query(
      `UPDATE comptes SET role = CASE WHEN id = $1 THEN 'admin' ELSE 'coordinateur' END WHERE id = $1 OR (role = 'admin' AND actif)`,
      [nouveau.id],
    );
    if (ancien) await this.fermerSessionsDe(ancien.id);
    await this.fermerSessionsDe(nouveau.id);
    return { ancien: ancien ? { ...ancien, role: 'coordinateur' } : null, nouveau: { ...nouveau, role: 'admin' } };
  }

  async lister(): Promise<(Compte & { derniere_connexion: string | null })[]> {
    const { rows } = await this.db.query(`SELECT ${COLONNES}, derniere_connexion FROM comptes ORDER BY (role = 'admin') DESC, actif DESC, email`);
    return rows.map((r) => ({ ...versCompte(r), derniere_connexion: r.derniere_connexion ? new Date(r.derniere_connexion as string).toISOString() : null }));
  }

  async parEmail(email: string): Promise<Compte | null> {
    const { rows } = await this.db.query(`SELECT ${COLONNES} FROM comptes WHERE email = $1`, [normaliser(email)]);
    return rows[0] ? versCompte(rows[0]) : null;
  }

  /** CLI : désactive un compte par son e-mail et ferme ses sessions (jamais le super admin). */
  async desactiver(email: string): Promise<boolean> {
    const c = await this.parEmail(email);
    if (!c) return false;
    await this.definirActif(c.id, false);
    return true;
  }

  /** CLI : mot de passe choisi au clavier par l'administrateur serveur ; à changer à la connexion sauf pour le super admin. */
  async changerMdp(email: string, mdp: string): Promise<boolean> {
    verifierMdpNeuf(mdp);
    const c = await this.parEmail(email);
    if (!c) return false;
    await this.db.query('UPDATE comptes SET hash_mdp = $2, doit_changer_mdp = $3 WHERE id = $1', [c.id, await hacher(mdp), c.role !== 'admin']);
    await this.fermerSessionsDe(c.id);
    return true;
  }

  /** Vérifie e-mail et mot de passe ; renvoie le compte actif ou null. */
  async connecter(email: unknown, mdp: unknown): Promise<Compte | null> {
    if (typeof email !== 'string' || typeof mdp !== 'string' || mdp.length > 256) return null;
    const { rows } = await this.db.query(`SELECT ${COLONNES}, hash_mdp FROM comptes WHERE email = $1`, [normaliser(email)]);
    const r = rows[0];
    if (!r) {
      await verifierMdp(mdp, await (hashFactice ??= hacher(randomBytes(16).toString('hex'))));
      return null;
    }
    if (!(await verifierMdp(mdp, String(r.hash_mdp))) || !r.actif) return null;
    await this.db.query('UPDATE comptes SET derniere_connexion = $2 WHERE id = $1', [r.id, this.iso]);
    return versCompte(r);
  }

  async ouvrirSession(compteId: string): Promise<{ jeton: string; expire_le: string }> {
    const jeton = randomBytes(32).toString('base64url');
    const expire_le = new Date(this.maintenant() + DUREE_SESSION_MS).toISOString();
    await this.db.query('INSERT INTO sessions (empreinte, compte_id, cree_le, expire_le) VALUES ($1, $2, $3, $4)', [sha256(jeton), compteId, this.iso, expire_le]);
    // Ménage : les sessions expirées ne servent plus à rien.
    await this.db.query('DELETE FROM sessions WHERE expire_le <= $1', [this.iso]);
    return { jeton, expire_le };
  }

  async session(jeton: string | undefined): Promise<Compte | null> {
    if (!jeton || !FORMAT_JETON.test(jeton)) return null;
    const { rows } = await this.db.query(
      'SELECT c.id, c.email, c.role, c.actif, c.doit_changer_mdp FROM sessions s JOIN comptes c ON c.id = s.compte_id WHERE s.empreinte = $1 AND s.expire_le > $2 AND c.actif',
      [sha256(jeton), this.iso],
    );
    return rows[0] ? versCompte(rows[0]) : null;
  }

  async fermerSession(jeton: string | undefined): Promise<void> {
    if (jeton && FORMAT_JETON.test(jeton)) await this.db.query('DELETE FROM sessions WHERE empreinte = $1', [sha256(jeton)]);
  }

  async journaliser(compteId: string | null, action: string, cible?: string | null): Promise<void> {
    await this.db.query('INSERT INTO journal_admin (compte_id, action, cible, quand) VALUES ($1, $2, $3, $4)', [compteId, action, cible ?? null, this.iso]);
  }

  async journal(limite = 50): Promise<{ email: string | null; action: string; cible: string | null; quand: string }[]> {
    const { rows } = await this.db.query(
      'SELECT c.email, j.action, j.cible, j.quand FROM journal_admin j LEFT JOIN comptes c ON c.id = j.compte_id ORDER BY j.quand DESC, j.id DESC LIMIT $1',
      [limite],
    );
    return rows.map((r) => ({ email: (r.email as string) ?? null, action: String(r.action), cible: (r.cible as string) ?? null, quand: new Date(r.quand as string).toISOString() }));
  }
}
