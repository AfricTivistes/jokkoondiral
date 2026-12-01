import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { Comptes, hacher, verifierMdp } from '../src/admin/comptes';
import { routeurAdmin } from '../src/admin/routes';
import { configurerStockage } from '../src/stockage';
import { basePostgres, SECRET_TEST } from './aides';

const EMAIL = 'coordination@exemple.org';
const MDP = 'mot-de-passe-de-test-123';

async function serveur(envSupp: NodeJS.ProcessEnv = {}) {
  const db = await basePostgres();
  const env: NodeJS.ProcessEnv = {
    STOCKAGE_SIGNALEMENTS: 'postgres',
    IDENTIFICATION: 'appareils',
    JK_SECRET: SECRET_TEST,
    COLLECT_URL: 'https://collecte.exemple.org/',
    DATA_DIR: mkdtempSync(join(tmpdir(), 'jk-admin-')),
    ...envSupp,
  };
  const stockage = await configurerStockage(env, { requeteur: db });
  const app = express();
  app.use('/api/admin', await routeurAdmin(stockage, env, { journal: () => {} }));
  const http = app.listen(0);
  const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api/admin`;
  let cookie = '';
  const appel = async (chemin: string, init: { method?: string; body?: unknown; sansEntete?: boolean; sansCookie?: boolean } = {}) => {
    const r = await fetch(base + chemin, {
      method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.sansEntete ? {} : { 'X-Requested-With': 'jokkoondiral' }),
        ...(cookie && !init.sansCookie ? { Cookie: cookie } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    return { status: r.status, corps: (await r.json()) as Record<string, any>, setCookie: sc };
  };
  return {
    db, stockage, appel,
    fermer: async () => {
      http.close();
      await new Promise((r) => setTimeout(r, 50));
      await db.close();
    },
  };
}

test('mot de passe : scrypt, jamais en clair, vérification', async () => {
  const h = await hacher('un-mot-de-passe-long');
  assert.match(h, /^scrypt\$16384\$8\$1\$/);
  assert.ok(!h.includes('un-mot-de-passe-long'));
  assert.equal(await verifierMdp('un-mot-de-passe-long', h), true);
  assert.equal(await verifierMdp('un-autre-mot-de-passe', h), false);
});

test('dashboard : connexion, session, en-tête obligatoire, limite d\'essais, déconnexion', async () => {
  const s = await serveur({ JK_ADMIN_EMAIL: EMAIL, JK_ADMIN_MOT_DE_PASSE: MDP });
  try {
    // Premier compte créé depuis l'environnement (admin).
    assert.equal(await new Comptes(s.db).nombre(), 1);

    assert.equal((await s.appel('/moi')).status, 401, 'sans session');
    assert.equal((await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: MDP }, sansEntete: true })).status, 403, 'en-tête X-Requested-With obligatoire');
    assert.equal((await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: 'faux-mot-de-passe' } })).status, 401);
    assert.equal((await s.appel('/connexion', { body: { email: 'inconnu@exemple.org', mot_de_passe: MDP } })).status, 401);

    const c = await s.appel('/connexion', { body: { email: ' Coordination@Exemple.org ', mot_de_passe: MDP } });
    assert.equal(c.status, 200);
    assert.deepEqual(c.corps.compte, { email: EMAIL, role: 'admin' });
    assert.match(c.setCookie!, /jk_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict/);
    const { rows } = await s.db.query<{ empreinte: string }>('SELECT empreinte FROM sessions');
    assert.ok(!c.setCookie!.includes(rows[0].empreinte), 'seule l\'empreinte du jeton est en base');
    assert.deepEqual((await s.appel('/moi')).corps, { email: EMAIL, role: 'admin' });

    assert.equal((await s.appel('/deconnexion', { body: {} })).status, 200);
    assert.equal((await s.appel('/moi')).status, 401, 'session fermée');

    // 5 échecs sur le même e-mail : bloqué, même avec le bon mot de passe.
    for (let i = 0; i < 5; i++) await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: `faux-${i}-xxxxxxxx` } });
    assert.equal((await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: MDP } })).status, 429);
  } finally {
    await s.fermer();
  }
});

test('dashboard : cycle de vie d\'un observateur, sans donnée nominative, avec journal', async () => {
  const s = await serveur();
  try {
    await new Comptes(s.db).creer(EMAIL, MDP, 'coordinateur');
    assert.equal((await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: MDP } })).status, 200);
    const identite = s.stockage.identite;

    // Créer : pseudonyme + lien, le téléphone n'est jamais renvoyé.
    const cree = await s.appel('/observateurs', { body: { bureau_vote: 'Bureau 12', expire_le: '2099-01-26T23:59:59Z', telephone: '+221770000000' } });
    assert.equal(cree.status, 201);
    assert.match(cree.corps.code, /^OBS-/);
    assert.match(cree.corps.lien, /^https:\/\/collecte\.exemple\.org\/#activer=/);
    const code = cree.corps.code as string;
    await s.appel('/observateurs', { body: { bureau_vote: 'Bureau 4' } });

    // Activation d'un téléphone avec ce lien, puis envoi accepté.
    const act = await identite.activer(cree.corps.lien.split('#activer=')[1]);
    const entete = `Appareil ${act.corps.appareil_id}.${act.corps.secret}`;
    assert.equal((await identite.authentifier(entete)).ok, true);

    // Liste : pagination, recherche, statut, téléphones actifs, dernier envoi.
    await new Promise((r) => setTimeout(r, 50)); // toucherAppareil est asynchrone
    const liste = await s.appel('/observateurs?page=1&par_page=1');
    assert.equal(liste.corps.total, 2);
    assert.equal(liste.corps.data.length, 1);
    const trouve = await s.appel('/observateurs?q=bureau%2012');
    assert.equal(trouve.corps.total, 1);
    assert.equal(trouve.corps.data[0].code, code);
    assert.equal(trouve.corps.data[0].telephones_actifs, 1);
    assert.ok(trouve.corps.data[0].dernier_envoi);
    assert.equal(trouve.corps.data[0].lien_en_attente, false);
    const texte = JSON.stringify(trouve.corps);
    assert.ok(!texte.includes('770000000') && !texte.includes('telephone_chiffre'), 'aucun numéro dans la liste');

    // Fiche : téléphones, numéro seulement signalé comme présent.
    const fiche = await s.appel(`/observateurs/${code.toLowerCase()}`);
    assert.equal(fiche.status, 200);
    assert.equal(fiche.corps.telephone_enregistre, true);
    assert.equal(fiche.corps.appareils.length, 1);
    assert.ok(!JSON.stringify(fiche.corps).includes('empreinte'));
    assert.equal((await s.appel('/observateurs/OBS-ZZZZZZ')).status, 404);

    // Désactiver → envoi refusé ; statut filtré ; nouveau lien refusé.
    assert.equal((await s.appel(`/observateurs/${code}/desactiver`, { body: {} })).status, 200);
    assert.deepEqual(await identite.authentifier(entete), { ok: false, erreur: 'inactif' });
    assert.equal((await s.appel('/observateurs?statut=desactive')).corps.total, 1);
    assert.equal((await s.appel(`/observateurs/${code}/lien`, { body: {} })).status, 409);

    // Réactiver → le même téléphone refonctionne.
    const re = await s.appel(`/observateurs/${code}/reactiver`, { body: {} });
    assert.equal(re.status, 200);
    assert.equal(re.corps.expire_le, '2099-01-26T23:59:59.000Z', 'fin de validité conservée');
    assert.equal((await identite.authentifier(entete)).ok, true);

    // Nouveau lien → deuxième téléphone ; révoquer le premier seulement.
    const lien = await s.appel(`/observateurs/${code}/lien`, { body: {} });
    assert.equal(lien.status, 201);
    const act2 = await identite.activer(lien.corps.lien.split('#activer=')[1]);
    const entete2 = `Appareil ${act2.corps.appareil_id}.${act2.corps.secret}`;
    const rev = await s.appel(`/appareils/${act.corps.appareil_id}/revoquer`, { body: {} });
    assert.equal(rev.status, 200);
    assert.equal(rev.corps.code, code);
    assert.deepEqual(await identite.authentifier(entete), { ok: false, erreur: 'revoque' });
    assert.equal((await identite.authentifier(entete2)).ok, true, 'l\'autre téléphone continue');
    assert.equal((await s.appel(`/appareils/${act.corps.appareil_id}/revoquer`, { body: {} })).status, 404, 'déjà révoqué');

    // Journal : qui a fait quoi.
    const j = await s.appel('/journal');
    const actions = j.corps.data.map((l: { action: string }) => l.action);
    for (const a of ['connexion', 'observateur.creer', 'observateur.desactiver', 'observateur.reactiver', 'observateur.lien', 'appareil.revoquer']) assert.ok(actions.includes(a), a);
    assert.ok(j.corps.data.every((l: { email: string }) => l.email === EMAIL));

    // Résumé de l'accueil.
    const r = await s.appel('/resume');
    assert.deepEqual(r.corps.observateurs, { actifs: 2, telephones_actifs: 1 });
  } finally {
    await s.fermer();
  }
});

test('dashboard : signalements en lecture seule, filtrés, avec le bureau de l\'observateur', async () => {
  const s = await serveur();
  try {
    await new Comptes(s.db).creer(EMAIL, MDP);
    await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: MDP } });
    const { observateur } = await s.stockage.identite.creerObservateur({ bureau_vote: 'Bureau 7' });
    for (const [i, gravite] of ['moyenne', 'critique', 'moyenne'].entries()) {
      await s.stockage.principal.enregistrer({ title: `Signalement ${i}`, status: 'pending', source: 'web', instance_id: `uuid:${i}`, numero_suivi: `JK-0000000${i}`, categorie: 'materiel', gravite, code_collecteur: observateur.code, lieu_texte: 'Thiès' }, { pieces: [] } as never);
    }
    const tout = await s.appel('/signalements');
    assert.equal(tout.corps.total, 3);
    assert.equal(tout.corps.data[0].bureau_vote, 'Bureau 7');
    assert.equal(tout.corps.data[0].observateur, observateur.code);
    const critiques = await s.appel('/signalements?gravite=critique');
    assert.equal(critiques.corps.total, 1);
    assert.equal(critiques.corps.data[0].numero_suivi, 'JK-00000001');
    assert.equal((await s.appel('/resume')).corps.signalements.total, 3);
    assert.equal((await s.appel('/signalements', { method: 'DELETE' })).status, 404, 'aucune écriture sur les signalements');
  } finally {
    await s.fermer();
  }
});

test('dashboard : fiche d\'un signalement et décisions de vérification tracées (M1)', async () => {
  const s = await serveur();
  try {
    await new Comptes(s.db).creer(EMAIL, MDP);
    const { observateur } = await s.stockage.identite.creerObservateur({ bureau_vote: 'Bureau 9' });
    await s.stockage.principal.enregistrer({
      title: 'Matériel manquant — Thiès', description: 'Pas assez de bulletins.', status: 'pending', source: 'web', instance_id: 'uuid:m1',
      numero_suivi: 'JK-0000M001', categorie: 'materiel', gravite: 'moyenne', source_information: 'vu', confiance: 'sur',
      code_collecteur: observateur.code, lieu_texte: 'Thiès', latitude: 14.79, longitude: -16.93, extra: { tension: 'oui' }, pieces_attendues: 1,
      appareil_id: '0b6c1c8e-1f4e-4c62-9a3e-1d2b3c4d5e6f',
    }, {} as never);
    const { rows } = await s.db.query<{ id: number }>("SELECT id FROM base_reports WHERE numero_suivi = 'JK-0000M001'");
    const id = rows[0].id;

    assert.equal((await s.appel(`/signalements/${id}`)).status, 401, 'sans session');
    await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: MDP } });

    // Fiche complète, sans identifiant complet du téléphone.
    const f = await s.appel(`/signalements/${id}`);
    assert.equal(f.status, 200);
    assert.equal(f.corps.description, 'Pas assez de bulletins.');
    assert.equal(f.corps.latitude, 14.79);
    assert.equal(f.corps.bureau_vote, 'Bureau 9');
    assert.deepEqual(f.corps.extra, { tension: 'oui' });
    assert.equal(f.corps.telephone, '0b6c1c8e');
    assert.equal(f.corps.statut, 'pending');
    assert.deepEqual(f.corps.decisions, []);
    assert.equal((await s.appel('/signalements/999999')).status, 404);
    assert.equal((await s.appel('/signalements/abc')).status, 404);

    // Rejet sans motif refusé ; statut inconnu refusé ; aucune trace.
    assert.equal((await s.appel(`/signalements/${id}/decision`, { body: { statut: 'rejected' } })).status, 400);
    assert.equal((await s.appel(`/signalements/${id}/decision`, { body: { statut: 'publie' } })).status, 400);
    assert.equal((await s.appel(`/signalements/${id}/decision`, { body: { statut: 'verified' }, sansEntete: true })).status, 403);

    // Vérifié, puis rejeté avec motif, puis remis à vérifier : historique complet, le plus récent d'abord.
    assert.equal((await s.appel(`/signalements/${id}/decision`, { body: { statut: 'verified', note: 'Confirmé par téléphone' } })).status, 200);
    assert.equal((await s.appel('/signalements?status=verified')).corps.total, 1);
    assert.equal((await s.appel(`/signalements/${id}/decision`, { body: { statut: 'rejected', motif: 'Doublon de JK-0000M000' } })).status, 200);
    assert.equal((await s.appel(`/signalements/${id}/decision`, { body: { statut: 'pending' } })).status, 200);
    const h = await s.appel(`/signalements/${id}`);
    assert.equal(h.corps.statut, 'pending');
    assert.deepEqual(h.corps.decisions.map((d: { statut: string }) => d.statut), ['pending', 'rejected', 'verified']);
    assert.equal(h.corps.decisions[1].motif, 'Doublon de JK-0000M000');
    assert.equal(h.corps.decisions[2].note, 'Confirmé par téléphone');
    assert.ok(h.corps.decisions.every((d: { par: string }) => d.par === EMAIL));
    assert.equal((await s.appel('/signalements/999999/decision', { body: { statut: 'verified' } })).status, 404);

    const actions = (await s.appel('/journal')).corps.data.map((l: { action: string }) => l.action);
    for (const a of ['signalement.verified', 'signalement.rejected', 'signalement.pending']) assert.ok(actions.includes(a), a);
  } finally {
    await s.fermer();
  }
});

test('dashboard : sans registre PostgreSQL, la gestion des observateurs répond 501', async () => {
  const s = await serveur({ IDENTIFICATION: 'codes', COLLECT_CODES: 'EQ01' });
  try {
    await new Comptes(s.db).creer(EMAIL, MDP);
    await s.appel('/connexion', { body: { email: EMAIL, mot_de_passe: MDP } });
    assert.equal((await s.appel('/observateurs')).status, 501);
    assert.equal((await s.appel('/sante')).corps.gestion_observateurs, false);
  } finally {
    await s.fermer();
  }
});
