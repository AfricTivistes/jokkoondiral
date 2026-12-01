// Comptes de la coordination pour le dashboard (outils S1, R5).
//
// - Mots de passe hachés avec scrypt (node:crypto, aucune dépendance), comparés en temps constant.
// - Session : jeton aléatoire de 256 bits dans un cookie httpOnly ; la base n'en garde que le SHA-256.
// - Journal : chaque action d'écriture est tracée (qui, quoi, quand), sans numéro ni nom.

import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { Requeteur } from '../stockage/postgres';

export type Role = 'admin' | 'coordinateur';
export const ROLES: readonly Role[] = ['admin', 'coordinateur'];

export interface Compte {
  id: string;
  email: string;
  role: Role;
  actif: boolean;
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
const versCompte = (r: Record<string, unknown>): Compte => ({ id: String(r.id), email: String(r.email), role: r.role as Role, actif: Boolean(r.actif) });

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

  async creer(email: string, mdp: string, role: Role = 'coordinateur'): Promise<Compte> {
    const e = normaliser(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('Adresse e-mail invalide');
    if (mdp.length < LONGUEUR_MIN_MDP) throw new Error(`Mot de passe trop court (${LONGUEUR_MIN_MDP} caractères au moins)`);
    if (!ROLES.includes(role)) throw new Error(`Rôle inconnu : ${role} (${ROLES.join(', ')})`);
    const compte: Compte = { id: randomUUID(), email: e, role, actif: true };
    await this.db.query('INSERT INTO comptes (id, email, hash_mdp, role) VALUES ($1, $2, $3, $4)', [compte.id, e, await hacher(mdp), role]);
    return compte;
  }

  async lister(): Promise<(Compte & { derniere_connexion: string | null })[]> {
    const { rows } = await this.db.query('SELECT id, email, role, actif, derniere_connexion FROM comptes ORDER BY email');
    return rows.map((r) => ({ ...versCompte(r), derniere_connexion: r.derniere_connexion ? new Date(r.derniere_connexion as string).toISOString() : null }));
  }

  /** Désactive un compte et ferme toutes ses sessions. */
  async desactiver(email: string): Promise<boolean> {
    const { rows } = await this.db.query<{ id: string }>('UPDATE comptes SET actif = false WHERE email = $1 RETURNING id', [normaliser(email)]);
    if (!rows[0]) return false;
    await this.db.query('DELETE FROM sessions WHERE compte_id = $1', [rows[0].id]);
    return true;
  }

  async changerMdp(email: string, mdp: string): Promise<boolean> {
    if (mdp.length < LONGUEUR_MIN_MDP) throw new Error(`Mot de passe trop court (${LONGUEUR_MIN_MDP} caractères au moins)`);
    const { rows } = await this.db.query<{ id: string }>('UPDATE comptes SET hash_mdp = $2, actif = true WHERE email = $1 RETURNING id', [normaliser(email), await hacher(mdp)]);
    if (!rows[0]) return false;
    await this.db.query('DELETE FROM sessions WHERE compte_id = $1', [rows[0].id]);
    return true;
  }

  /** Vérifie e-mail et mot de passe ; renvoie le compte actif ou null. */
  async connecter(email: unknown, mdp: unknown): Promise<Compte | null> {
    if (typeof email !== 'string' || typeof mdp !== 'string' || mdp.length > 256) return null;
    const { rows } = await this.db.query('SELECT id, email, role, actif, hash_mdp FROM comptes WHERE email = $1', [normaliser(email)]);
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
      'SELECT c.id, c.email, c.role, c.actif FROM sessions s JOIN comptes c ON c.id = s.compte_id WHERE s.empreinte = $1 AND s.expire_le > $2 AND c.actif',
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
