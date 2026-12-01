// API d'administration du dashboard (outils R5, S1, M1) — montée sur /api/admin.
//
// Accès : comptes de la coordination (table comptes), session par cookie httpOnly SameSite=Strict.
// Le dashboard est servi sur la même origine (relais /webhooks/* de Netlify ou du proxy Vite) :
// aucun jeton dans le navigateur, pas de CORS. Toute requête d'écriture doit porter
// « X-Requested-With: jokkoondiral » (protection supplémentaire contre les requêtes intersites).
//
// Requiert PostgreSQL (STOCKAGE_SIGNALEMENTS ou REGISTRE_OBSERVATEURS=postgres). La gestion des
// observateurs requiert le registre PostgreSQL ; avec NocoDB, elle se fait dans NocoDB (réponse 501).
//
// Premier compte : pnpm comptes ajouter <email> --role admin, ou, sur une base injoignable
// de l'extérieur (Render…), JK_ADMIN_EMAIL + JK_ADMIN_MOT_DE_PASSE(_FILE) créent le compte
// au démarrage si aucun n'existe (à retirer ensuite).

import express, { Router, type NextFunction, type Request, type Response } from 'express';
import type { Stockage } from '../stockage';
import { lireSecret } from '../stockage/securite';
import type { StatutObservateur } from '../stockage/types';
import { estRole, LIBELLES_ROLES, PERMISSIONS, peut, type Permission } from '@jokkoondiral/shared';
import { Comptes, DUREE_SESSION_MS, mdpTemporaire, RefusCompte, type Compte } from './comptes';

const COOKIE = 'jk_session';
const ENTETE_CSRF = 'jokkoondiral';
// Par compte : 5 échecs / 15 min. Par adresse : frein large seulement, car derrière un relais
// (Netlify, reverse proxy) toute la coordination peut partager la même adresse vue du serveur.
const ESSAIS_MAX = 5;
const ESSAIS_MAX_ADRESSE = 50;
const FENETRE_ESSAIS_MS = 15 * 60 * 1000;
const STATUTS: StatutObservateur[] = ['actif', 'desactive', 'expire'];
const FORMAT_CODE = /^OBS-[0-9A-Z]{4,12}$/;
const FORMAT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STATUTS_SIGNALEMENT = ['pending', 'verified', 'rejected'] as const;
type StatutSignalement = (typeof STATUTS_SIGNALEMENT)[number];

type ReqAuth = Request & { compte?: Compte };

export interface OptionsAdmin {
  maintenant?: () => number;
  journal?: (m: string) => void;
}

function lireCookie(req: Request, nom: string): string | undefined {
  for (const morceau of (req.get('Cookie') || '').split(';')) {
    const [k, ...v] = morceau.trim().split('=');
    if (k === nom) return v.join('=');
  }
  return undefined;
}

type Gestionnaire = (req: ReqAuth, res: Response, next: NextFunction) => unknown;
/** Express 4 ne transmet pas les erreurs des fonctions async : on les renvoie au gestionnaire d'erreurs. */
const enveloppe = (g: Gestionnaire) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve(g(req as ReqAuth, res, next)).catch(next);
};

const entier = (v: unknown, defaut: number, max: number) => {
  const n = Number.parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : defaut;
};
const texte = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const dateValide = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** Crée le premier compte depuis l'environnement si la table est vide. */
export async function amorcerCompte(comptes: Comptes, env: NodeJS.ProcessEnv): Promise<string | null> {
  const email = env.JK_ADMIN_EMAIL;
  const mdp = lireSecret(env, 'JK_ADMIN_MOT_DE_PASSE');
  if (!email || !mdp || (await comptes.nombre()) > 0) return null;
  await comptes.creer(email, mdp, 'admin');
  return email;
}

export async function routeurAdmin(stockage: Stockage, env: NodeJS.ProcessEnv = process.env, o: OptionsAdmin = {}): Promise<Router> {
  const routeur = Router();
  const maintenant = o.maintenant ?? Date.now;
  const journal = o.journal ?? console.log;
  const repondre = (res: Response, status: number, corps: unknown) => res.status(status).set('Cache-Control', 'no-store').json(corps);

  if (!stockage.base) {
    journal('ℹ️  Dashboard : API d\'administration désactivée (aucune base PostgreSQL configurée)');
    routeur.use((_req, res) => repondre(res, 503, { ok: false, erreur: 'admin_sans_postgres' }));
    return routeur;
  }
  const db = stockage.base;
  const comptes = new Comptes(db, maintenant);
  const amorce = await amorcerCompte(comptes, env);
  if (amorce) journal(`👤 Dashboard : premier compte créé (${amorce}). Retirer JK_ADMIN_MOT_DE_PASSE de l'environnement.`);

  const registre = stockage.registre;
  const gestion = registre?.gestion ?? null;
  const identite = stockage.identite;

  // Essais de connexion : par e-mail et par adresse (mémoire du processus).
  const essais = new Map<string, { n: number; debut: number }>();
  const bloque = (cle: string, max: number) => {
    const e = essais.get(cle);
    return Boolean(e && maintenant() - e.debut < FENETRE_ESSAIS_MS && e.n >= max);
  };
  const echec = (cle: string) => {
    const e = essais.get(cle);
    if (!e || maintenant() - e.debut >= FENETRE_ESSAIS_MS) essais.set(cle, { n: 1, debut: maintenant() });
    else e.n++;
  };

  const ecrireCookie = (res: Response, valeur: string, maxAgeS: number) =>
    res.set('Set-Cookie', `${COOKIE}=${valeur}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeS}`);

  const get = (chemin: string, ...g: Gestionnaire[]) => routeur.get(chemin, ...g.map(enveloppe));
  const post = (chemin: string, ...g: Gestionnaire[]) => routeur.post(chemin, ...g.map(enveloppe));

  /** Refuse (403) ce que le rôle du compte ne permet pas (matrice : packages/shared/src/roles.ts). */
  const exiger = (permission: Permission): Gestionnaire => (req, res, next) => {
    if (!peut(req.compte?.role, permission)) return repondre(res, 403, { ok: false, erreur: 'interdit' });
    next();
  };
  const refus = (res: Response, e: unknown) => {
    if (e instanceof RefusCompte) return repondre(res, /existe$/.test(e.code) ? 409 : e.code === 'compte_inconnu' ? 404 : e.code === 'identifiants' ? 401 : 400, { ok: false, erreur: e.code, detail: e.message });
    throw e;
  };

  routeur.use(express.json({ limit: '16kb' }));

  // Requêtes d'écriture : en-tête obligatoire (un formulaire d'un autre site ne peut pas l'ajouter).
  routeur.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.get('X-Requested-With') !== ENTETE_CSRF) return repondre(res, 403, { ok: false, erreur: 'entete_manquant' });
    next();
  });

  post('/connexion', async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase().slice(0, 255);
    const cleEmail = `e:${email}`;
    const cleIp = `ip:${req.ip}`;
    if (bloque(cleEmail, ESSAIS_MAX) || bloque(cleIp, ESSAIS_MAX_ADRESSE)) return repondre(res, 429, { ok: false, erreur: 'trop_d_essais' });
    const compte = await comptes.connecter(email, req.body?.mot_de_passe);
    if (!compte) {
      echec(cleEmail);
      echec(cleIp);
      await comptes.journaliser(null, 'connexion.echec', email.slice(0, 100) || null);
      return repondre(res, 401, { ok: false, erreur: 'identifiants' });
    }
    essais.delete(cleEmail);
    const s = await comptes.ouvrirSession(compte.id);
    await comptes.journaliser(compte.id, 'connexion', null);
    ecrireCookie(res, s.jeton, DUREE_SESSION_MS / 1000);
    repondre(res, 200, { ok: true, compte: { email: compte.email, role: compte.role, doit_changer_mdp: compte.doit_changer_mdp }, expire_le: s.expire_le });
  });

  // Tout ce qui suit exige une session valide.
  routeur.use(enveloppe(async (req, res, next) => {
    const compte = await comptes.session(lireCookie(req, COOKIE));
    if (!compte) return repondre(res, 401, { ok: false, erreur: 'session' });
    req.compte = compte;
    next();
  }));

  post('/deconnexion', async (req, res) => {
    await comptes.fermerSession(lireCookie(req, COOKIE));
    ecrireCookie(res, '', 0);
    repondre(res, 200, { ok: true });
  });

  get('/moi', (req, res) => {
    const c = req.compte!;
    repondre(res, 200, { email: c.email, role: c.role, permissions: PERMISSIONS[c.role] ?? [], doit_changer_mdp: c.doit_changer_mdp });
  });

  // Chaque compte change son propre mot de passe (l'actuel est exigé).
  post('/moi/mot-de-passe', async (req, res) => {
    try {
      await comptes.changerMonMdp(req.compte!.id, req.body?.actuel, req.body?.nouveau);
    } catch (e) {
      return refus(res, e);
    }
    await comptes.journaliser(req.compte!.id, 'compte.mot_de_passe', null);
    repondre(res, 200, { ok: true });
  });

  // Mot de passe temporaire : rien d'autre tant qu'il n'est pas changé.
  routeur.use((req: ReqAuth, res, next) => {
    if (req.compte?.doit_changer_mdp) return repondre(res, 403, { ok: false, erreur: 'changer_mdp' });
    next();
  });

  get('/sante', async (_req, res) => {
    const depots = await stockage.sante();
    repondre(res, 200, {
      ok: depots.every((d) => d.ok),
      identification: identite.mode,
      registre: registre?.nom ?? null,
      gestion_observateurs: Boolean(gestion),
      depots,
    });
  });

  get('/resume', exiger('signalements.lire'), async (req, res) => {
    const iso = new Date(maintenant()).toISOString();
    const veille = new Date(maintenant() - 24 * 3600 * 1000).toISOString();
    const s = await db.query<{ total: string; jour: string }>('SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE created_at > $1) AS jour FROM base_reports', [veille]);
    let observateurs = null;
    if (gestion && peut(req.compte!.role, 'observateurs.lire')) {
      const r = await db.query<{ actifs: string; telephones: string }>(
        `SELECT (SELECT COUNT(*) FROM observateurs WHERE actif AND (expire_le IS NULL OR expire_le > $1)) AS actifs,
                (SELECT COUNT(*) FROM appareils a JOIN observateurs o ON o.id = a.observateur_id
                  WHERE a.revoque_le IS NULL AND o.actif AND (o.expire_le IS NULL OR o.expire_le > $1)) AS telephones`,
        [iso],
      );
      observateurs = { actifs: Number(r.rows[0].actifs), telephones_actifs: Number(r.rows[0].telephones) };
    }
    repondre(res, 200, { signalements: { total: Number(s.rows[0].total), dernieres_24h: Number(s.rows[0].jour) }, observateurs });
  });

  get('/journal', exiger('journal.lire'), async (req, res) => {
    repondre(res, 200, { data: await comptes.journal(entier(req.query.limite, 20, 200)) });
  });

  // ── Signalements (lecture seule) ───────────────────────────
  get('/signalements', exiger('signalements.lire'), async (req, res) => {
    const page = entier(req.query.page, 1, 100000);
    const parPage = entier(req.query.par_page, 20, 100);
    const params: unknown[] = [];
    const conditions: string[] = [];
    for (const col of ['gravite', 'categorie', 'status'] as const) {
      const v = texte(req.query[col], 50);
      if (v) {
        params.push(v);
        conditions.push(`r.${col} = $${params.length}`);
      }
    }
    const ou = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(parPage, (page - 1) * parPage);
    const { rows } = await db.query(
      `SELECT r.id, r.numero_suivi, r.created_at, r.heure_declaree, r.categorie, r.gravite, r.status, r.source,
              r.lieu_texte, r.code_collecteur, r.pieces_attendues, o.bureau_vote, COUNT(*) OVER () AS total
         FROM base_reports r LEFT JOIN observateurs o ON o.code = r.code_collecteur
         ${ou}
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ).catch(async (e) => {
      // Sans registre PostgreSQL, la table observateurs peut manquer : lecture sans le bureau.
      if (!/observateurs/.test((e as Error).message)) throw e;
      return db.query(
        `SELECT r.id, r.numero_suivi, r.created_at, r.heure_declaree, r.categorie, r.gravite, r.status, r.source,
                r.lieu_texte, r.code_collecteur, r.pieces_attendues, NULL AS bureau_vote, COUNT(*) OVER () AS total
           FROM base_reports r ${ou} ORDER BY r.created_at DESC, r.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );
    });
    const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
    const voitRegistre = peut(req.compte!.role, 'observateurs.lire');
    repondre(res, 200, {
      total: rows.length ? Number(rows[0].total) : 0,
      data: rows.map((r) => ({
        id: Number(r.id),
        numero_suivi: r.numero_suivi ?? null,
        recu_le: iso(r.created_at),
        heure_declaree: iso(r.heure_declaree),
        categorie: r.categorie ?? null,
        gravite: r.gravite ?? null,
        statut: r.status ?? null,
        source: r.source ?? null,
        lieu: r.lieu_texte ?? null,
        observateur: r.code_collecteur ?? null,
        bureau_vote: voitRegistre ? (r.bureau_vote ?? null) : null,
        photos: Number(r.pieces_attendues ?? 0),
      })),
    });
  });

  // ── Fiche et vérification d'un signalement (M1) ───────────
  const isoOuNull = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  const avecRegistre = async () => (await db.query<{ ok: boolean }>("SELECT to_regclass('public.observateurs') IS NOT NULL AS ok")).rows[0]?.ok;

  get('/signalements/:id', exiger('signalements.lire'), async (req, res) => {
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isSafeInteger(id) || id < 1) return repondre(res, 404, { ok: false, erreur: 'signalement_inconnu' });
    // Le bureau et le téléphone viennent du registre : réservés aux rôles qui voient les observateurs.
    const voitRegistre = peut(req.compte!.role, 'observateurs.lire');
    const bureau = voitRegistre && (await avecRegistre()) ? '(SELECT o.bureau_vote FROM observateurs o WHERE o.code = r.code_collecteur)' : 'NULL';
    const { rows } = await db.query(
      `SELECT r.id, r.numero_suivi, r.title, r.description, r.status, r.source, r.created_at, r.updated_at, r.heure_declaree,
              r.lieu_texte, r.latitude, r.longitude, r.categorie, r.gravite, r.source_information, r.confiance,
              r.extra, r.extensions, r.protocole, r.pieces_attendues, r.code_collecteur, r.appareil_id, ${bureau} AS bureau_vote
         FROM base_reports r WHERE r.id = $1`,
      [id],
    );
    const r = rows[0];
    if (!r) return repondre(res, 404, { ok: false, erreur: 'signalement_inconnu' });
    const decisions = await db.query(
      `SELECT d.statut, d.motif, d.note, d.quand, c.email FROM decisions_signalement d LEFT JOIN comptes c ON c.id = d.compte_id
        WHERE d.signalement_id = $1 ORDER BY d.quand DESC, d.id DESC`,
      [id],
    );
    const nombre = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    repondre(res, 200, {
      id: Number(r.id),
      numero_suivi: r.numero_suivi ?? null,
      titre: r.title ?? null,
      description: r.description ?? null,
      statut: r.status ?? 'pending',
      source: r.source ?? null,
      recu_le: isoOuNull(r.created_at),
      modifie_le: isoOuNull(r.updated_at),
      heure_declaree: isoOuNull(r.heure_declaree),
      lieu: r.lieu_texte ?? null,
      latitude: nombre(r.latitude),
      longitude: nombre(r.longitude),
      categorie: r.categorie ?? null,
      gravite: r.gravite ?? null,
      source_information: r.source_information ?? null,
      confiance: r.confiance ?? null,
      extra: r.extra ?? null,
      protocole: r.protocole ?? null,
      extensions: r.extensions ?? null,
      photos: Number(r.pieces_attendues ?? 0),
      observateur: r.code_collecteur ?? null,
      bureau_vote: r.bureau_vote ?? null,
      // Début de l'identifiant seulement : de quoi distinguer deux téléphones d'un même observateur.
      telephone: voitRegistre && r.appareil_id ? String(r.appareil_id).slice(0, 8) : null,
      decisions: decisions.rows.map((d) => ({ statut: d.statut, motif: d.motif ?? null, note: d.note ?? null, quand: isoOuNull(d.quand), par: d.email ?? null })),
    });
  });

  post('/signalements/:id/decision', exiger('signalements.decider'), async (req, res) => {
    const id = Number.parseInt(String(req.params.id), 10);
    const statut = req.body?.statut as StatutSignalement;
    if (!STATUTS_SIGNALEMENT.includes(statut)) return repondre(res, 400, { ok: false, erreur: 'statut' });
    const motif = texte(req.body?.motif, 500) ?? null;
    const note = texte(req.body?.note, 2000) ?? null;
    if (statut === 'rejected' && !motif) return repondre(res, 400, { ok: false, erreur: 'motif_obligatoire' });
    if (!Number.isSafeInteger(id) || id < 1) return repondre(res, 404, { ok: false, erreur: 'signalement_inconnu' });
    const quand = new Date(maintenant()).toISOString();
    // Une seule requête : le statut et l'historique changent ensemble ou pas du tout.
    const { rows } = await db.query<{ id: string }>(
      `WITH maj AS (UPDATE base_reports SET status = $2, updated_at = $6 WHERE id = $1 RETURNING id)
       INSERT INTO decisions_signalement (signalement_id, compte_id, statut, motif, note, quand)
       SELECT id, $3, $2, $4, $5, $6 FROM maj RETURNING id`,
      [id, statut, req.compte!.id, motif, note, quand],
    );
    if (!rows[0]) return repondre(res, 404, { ok: false, erreur: 'signalement_inconnu' });
    await comptes.journaliser(req.compte!.id, `signalement.${statut}`, String(id));
    repondre(res, 200, { ok: true, id, statut });
  });

  // ── Observateurs (registre PostgreSQL) ─────────────────────
  const avecGestion: Gestionnaire = (_req, res, next) => {
    if (identite.mode !== 'appareils' || !registre || !gestion) {
      return repondre(res, 501, { ok: false, erreur: 'registre_non_gere', detail: identite.mode !== 'appareils' ? 'IDENTIFICATION=codes : pas de registre' : 'Registre NocoDB : gérer les observateurs dans NocoDB' });
    }
    next();
  };
  const trace = (req: ReqAuth, action: string, cible: string | null) => comptes.journaliser(req.compte!.id, action, cible);
  const parCode = async (req: Request, res: Response) => {
    const code = String(req.params.code || '').toUpperCase();
    const obs = FORMAT_CODE.test(code) ? await registre!.observateurParCode(code) : null;
    if (!obs) repondre(res, 404, { ok: false, erreur: 'observateur_inconnu' });
    return obs;
  };

  get('/observateurs', exiger('observateurs.lire'), avecGestion, async (req, res) => {
    const statut = STATUTS.includes(req.query.statut as StatutObservateur) ? (req.query.statut as StatutObservateur) : undefined;
    repondre(res, 200, await gestion!.listerObservateurs({
      page: entier(req.query.page, 1, 100000),
      parPage: entier(req.query.par_page, 20, 100),
      recherche: texte(req.query.q, 100),
      statut,
      maintenant: new Date(maintenant()).toISOString(),
    }));
  });

  post('/observateurs', exiger('observateurs.gerer'), avecGestion, async (req, res) => {
    const b = req.body ?? {};
    if (b.expire_le !== undefined && b.expire_le !== null && b.expire_le !== '' && !dateValide(b.expire_le)) return repondre(res, 400, { ok: false, erreur: 'expire_le' });
    const r = await identite.creerObservateur({
      bureau_vote: texte(b.bureau_vote, 100),
      expire_le: dateValide(b.expire_le) ? new Date(b.expire_le).toISOString() : undefined,
      telephone: texte(b.telephone, 30),
    });
    await trace(req, 'observateur.creer', r.observateur.code);
    repondre(res, 201, { ok: true, code: r.observateur.code, bureau_vote: r.observateur.bureau_vote ?? null, lien: r.lien, lien_expire_le: r.expire_le });
  });

  get('/observateurs/:code', exiger('observateurs.lire'), avecGestion, async (req, res) => {
    const obs = await parCode(req, res);
    if (!obs) return;
    const appareils = await gestion!.appareilsDe(obs.id);
    repondre(res, 200, {
      code: obs.code,
      bureau_vote: obs.bureau_vote ?? null,
      actif: obs.actif,
      expire_le: obs.expire_le ?? null,
      expire: Boolean(obs.expire_le && Date.parse(obs.expire_le) <= maintenant()),
      telephone_enregistre: Boolean(obs.telephone_chiffre),
      // Lien en attente (non utilisé) : la coordination peut réafficher le QR.
      lien_activation: obs.lien_activation ?? null,
      appareils: appareils.map((a) => ({ id: a.id, cree_le: a.cree_le, dernier_usage: a.dernier_usage ?? null, revoque_le: a.revoque_le ?? null })),
    });
  });

  post('/observateurs/:code/lien', exiger('observateurs.gerer'), avecGestion, async (req, res) => {
    const obs = await parCode(req, res);
    if (!obs) return;
    if (!obs.actif) return repondre(res, 409, { ok: false, erreur: 'observateur_desactive' });
    if (obs.expire_le && Date.parse(obs.expire_le) <= maintenant()) return repondre(res, 409, { ok: false, erreur: 'observateur_expire' });
    const r = await identite.creerLien(obs);
    await trace(req, 'observateur.lien', obs.code);
    repondre(res, 201, { ok: true, code: obs.code, lien: r.lien, lien_expire_le: r.expire_le });
  });

  post('/observateurs/:code/desactiver', exiger('observateurs.gerer'), avecGestion, async (req, res) => {
    const obs = await parCode(req, res);
    if (!obs) return;
    await identite.desactiver(obs.code);
    await trace(req, 'observateur.desactiver', obs.code);
    repondre(res, 200, { ok: true, code: obs.code, actif: false });
  });

  post('/observateurs/:code/reactiver', exiger('observateurs.gerer'), avecGestion, async (req, res) => {
    const obs = await parCode(req, res);
    if (!obs) return;
    const e = req.body?.expire_le;
    if (e !== undefined && e !== null && !dateValide(e)) return repondre(res, 400, { ok: false, erreur: 'expire_le' });
    const apres = await identite.reactiver(obs.code, e === undefined ? undefined : e === null ? null : new Date(e).toISOString());
    await trace(req, 'observateur.reactiver', obs.code);
    repondre(res, 200, { ok: true, code: obs.code, actif: true, expire_le: apres?.expire_le ?? null });
  });

  post('/appareils/:id/revoquer', exiger('observateurs.gerer'), avecGestion, async (req, res) => {
    const id = String(req.params.id || '');
    const code = FORMAT_UUID.test(id) ? await identite.revoquerAppareil(id) : null;
    if (!code) return repondre(res, 404, { ok: false, erreur: 'appareil_inconnu_ou_revoque' });
    await trace(req, 'appareil.revoquer', `${code} ${id.slice(0, 8)}`);
    repondre(res, 200, { ok: true, code, appareil_id: id });
  });

  // ── Comptes de l'équipe : super admin seulement (S1, ADR-0014) ──
  const vue = (c: Compte & { derniere_connexion?: string | null }) => ({
    id: c.id, email: c.email, role: c.role, actif: c.actif, doit_changer_mdp: c.doit_changer_mdp, derniere_connexion: c.derniere_connexion ?? null,
  });
  const cible = async (req: Request, res: Response) => {
    const c = await comptes.parId(String(req.params.id || ''));
    if (!c) repondre(res, 404, { ok: false, erreur: 'compte_inconnu' });
    return c;
  };

  get('/comptes', exiger('comptes.gerer'), async (_req, res) => {
    const liste = await comptes.lister();
    repondre(res, 200, { data: liste.map(vue), total: liste.length, roles: LIBELLES_ROLES });
  });

  get('/comptes/:id', exiger('comptes.gerer'), async (req, res) => {
    const c = await cible(req, res);
    if (c) repondre(res, 200, vue((await comptes.lister()).find((x) => x.id === c.id) ?? c));
  });

  // Création : mot de passe temporaire généré, renvoyé une seule fois, à changer à la première connexion.
  post('/comptes', exiger('comptes.gerer'), async (req, res) => {
    const role = req.body?.role;
    if (!estRole(role) || role === 'admin') return repondre(res, 400, { ok: false, erreur: 'role', detail: 'Rôle : coordinateur, moderateur ou lecteur' });
    const mdp = mdpTemporaire();
    let c: Compte;
    try {
      c = await comptes.creer(String(req.body?.email ?? ''), mdp, role, { temporaire: true });
    } catch (e) {
      return refus(res, e);
    }
    await comptes.journaliser(req.compte!.id, 'compte.creer', `${c.email} (${role})`);
    repondre(res, 201, { ok: true, compte: vue(c), mot_de_passe_temporaire: mdp });
  });

  post('/comptes/:id/role', exiger('comptes.gerer'), async (req, res) => {
    const c = await cible(req, res);
    if (!c) return;
    try {
      await comptes.changerRole(c.id, req.body?.role);
    } catch (e) {
      return refus(res, e);
    }
    await comptes.journaliser(req.compte!.id, 'compte.role', `${c.email} (${c.role} → ${req.body.role})`);
    repondre(res, 200, { ok: true });
  });

  for (const [chemin, actif] of [['desactiver', false], ['reactiver', true]] as const) {
    post(`/comptes/:id/${chemin}`, exiger('comptes.gerer'), async (req, res) => {
      const c = await cible(req, res);
      if (!c) return;
      if (c.id === req.compte!.id) return repondre(res, 400, { ok: false, erreur: 'soi_meme', detail: 'Action impossible sur son propre compte' });
      try {
        await comptes.definirActif(c.id, actif);
      } catch (e) {
        return refus(res, e);
      }
      await comptes.journaliser(req.compte!.id, `compte.${chemin}`, c.email);
      repondre(res, 200, { ok: true, actif });
    });
  }

  post('/comptes/:id/reinitialiser', exiger('comptes.gerer'), async (req, res) => {
    const c = await cible(req, res);
    if (!c) return;
    if (c.id === req.compte!.id) return repondre(res, 400, { ok: false, erreur: 'soi_meme', detail: 'Changer son propre mot de passe depuis « Mon compte »' });
    const mdp = await comptes.reinitialiserMdp(c.id);
    await comptes.journaliser(req.compte!.id, 'compte.reinitialiser', c.email);
    repondre(res, 200, { ok: true, mot_de_passe_temporaire: mdp });
  });

  // Transfert du rôle de super admin : mot de passe de l'admin actuel exigé ; il devient coordinateur.
  post('/comptes/:id/transferer-admin', exiger('comptes.gerer'), async (req, res) => {
    const c = await cible(req, res);
    if (!c) return;
    if (!(await comptes.verifierMdpDe(req.compte!.id, req.body?.mot_de_passe))) return repondre(res, 401, { ok: false, erreur: 'identifiants' });
    try {
      await comptes.transfererAdmin(c.id);
    } catch (e) {
      return refus(res, e);
    }
    await comptes.journaliser(req.compte!.id, 'compte.transferer_admin', c.email);
    repondre(res, 200, { ok: true });
  });

  routeur.use((_req, res) => repondre(res, 404, { ok: false, erreur: 'route_inconnue' }));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  routeur.use((e: Error, _req: Request, res: Response, _next: NextFunction) => {
    journal(`❌ Admin : ${e.message}`);
    repondre(res, 500, { ok: false, erreur: 'serveur' });
  });

  return routeur;
}
