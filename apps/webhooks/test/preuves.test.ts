// Coffre des preuves (outil M2) : dépôt d'une pièce, fiche scellée, droits minimaux, configuration.
// Les mêmes scénarios tournent avec les deux dépôts de fiches (disque et PostgreSQL réel via PGlite).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { deposer, empreinte, type PieceADeposer } from '../src/preuves/coffre';
import { DepotPreuvesDisque } from '../src/preuves/depot-disque';
import { DepotPreuvesNocoDB } from '../src/preuves/depot-nocodb';
import { DepotPreuvesPostgres } from '../src/preuves/depot-postgres';
import type { DepotPreuves } from '../src/preuves/types';
import { configurerStockage } from '../src/stockage';
import { migrer } from '../src/stockage/migrations';
import { clientNocoDB } from '../src/stockage/nocodb';
import type { Requeteur } from '../src/stockage/postgres';
import { fauxServeurs, SECRET_TEST } from './aides';

const SIGNALEMENT = 'uuid:0b6f6c1e-1111-4111-8111-111111111111';
const piece = (piece_id: string, contenu = 'faux jpeg'): PieceADeposer => ({
  instance_id: SIGNALEMENT, canal: 'collect', piece_id, type_mime: 'image/jpeg', contenu: Buffer.from(contenu), observateur_code: 'OBS-7K2Q9M',
});

async function basePreuves() {
  const db = new PGlite();
  await migrer(db as never);
  return db;
}

const NOCODB_TEST = { NOCODB_API_URL: 'http://nocodb:8080/api/v1/db/data/v1/jk', NOCODB_API_TOKEN: 't' };

const DEPOTS: Array<[string, (racine: string) => Promise<{ depot: DepotPreuves; db?: PGlite }>]> = [
  ['disque', async (racine) => ({ depot: new DepotPreuvesDisque(racine) })],
  ['NocoDB', async () => ({ depot: new DepotPreuvesNocoDB(clientNocoDB(NOCODB_TEST, fauxServeurs().f)) })],
  ['PostgreSQL', async () => { const db = await basePreuves(); return { depot: new DepotPreuvesPostgres(db as unknown as Requeteur), db }; }],
];

for (const [nom, fabriquer] of DEPOTS) {
  test(`coffre (${nom}) : empreinte, heure serveur, renvoi et envois simultanés sans doublon`, async () => {
    const racine = mkdtempSync(join(tmpdir(), 'jk-preuves-'));
    const { depot, db } = await fabriquer(racine);
    const o = { racine, depot, maintenant: () => Date.parse('2026-11-30T09:30:00Z') };

    const r = await deposer(piece('2c1d7a10-2222-4222-8222-222222222222'), o);
    assert.equal(r.statut, 'ajoutee');
    if (r.statut !== 'ajoutee') return;
    assert.equal(r.preuve.sha256, empreinte(Buffer.from('faux jpeg')));
    assert.equal(r.preuve.recue_le, '2026-11-30T09:30:00.000Z');
    assert.equal(r.preuve.nature, 'photo');
    assert.equal(r.preuve.chemin, '0b6f6c1e-1111-4111-8111-111111111111/2c1d7a10-2222-4222-8222-222222222222.jpg');
    assert.equal(readFileSync(join(racine, r.preuve.chemin), 'utf8'), 'faux jpeg', 'fichier écrit tel que reçu');

    const renvoi = await deposer(piece('2c1d7a10-2222-4222-8222-222222222222', 'autre contenu'), o);
    assert.equal(renvoi.statut, 'deja_presente');
    assert.equal(renvoi.statut === 'deja_presente' && renvoi.preuve.sha256, r.preuve.sha256, 'la fiche d\'origine est conservée');
    assert.equal(readFileSync(join(racine, r.preuve.chemin), 'utf8'), 'faux jpeg', 'le fichier n\'est jamais écrasé');

    const simultanes = await Promise.all([deposer(piece('p-simultanee'), o), deposer(piece('p-simultanee'), o)]);
    assert.deepEqual(simultanes.map((x) => x.statut).sort(), ['ajoutee', 'deja_presente']);
    await db?.close();
  });

  test(`coffre (${nom}) : pièces refusées sans rien écrire, fichier existant jamais écrasé`, async () => {
    const racine = mkdtempSync(join(tmpdir(), 'jk-preuves-'));
    const { depot, db } = await fabriquer(racine);
    const o = { racine, depot };
    assert.deepEqual(await deposer({ ...piece('x-pdf'), type_mime: 'application/pdf' }, o), { statut: 'refusee', raison: 'type' });
    assert.deepEqual(await deposer({ ...piece('x-vide'), contenu: Buffer.alloc(0) }, o), { statut: 'refusee', raison: 'taille' });
    assert.deepEqual(await deposer({ ...piece('x-gros'), contenu: Buffer.alloc(3 * 1024 * 1024 + 1) }, o), { statut: 'refusee', raison: 'taille' });
    for (const id of ['../../etc', '..', 'a/b', 'a\\b', '.cache']) {
      assert.deepEqual(await deposer(piece(id), o), { statut: 'refusee', raison: 'identifiant' }, `identifiant ${id}`);
    }
    assert.deepEqual(await deposer({ ...piece('x-ok'), instance_id: 'uuid:../../etc' }, o), { statut: 'refusee', raison: 'identifiant' });
    assert.equal(await depot.trouver('collect', 'x-pdf'), null, 'aucune fiche pour une pièce refusée');

    // Fichier déjà présent sans fiche (coupure entre l'écriture et la fiche) : accepté s'il est identique, jamais remplacé sinon.
    const dossier = join(racine, '0b6f6c1e-1111-4111-8111-111111111111');
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, 'x-identique.jpg'), 'faux jpeg');
    assert.equal((await deposer(piece('x-identique'), o)).statut, 'ajoutee');
    writeFileSync(join(dossier, 'x-different.jpg'), 'contenu altéré');
    await assert.rejects(deposer(piece('x-different'), o), /un fichier différent existe déjà/);
    assert.equal(readFileSync(join(dossier, 'x-different.jpg'), 'utf8'), 'contenu altéré');
    await db?.close();
  });
}

test('coffre (disque) : fiche lisible à côté de la pièce, index à part', async () => {
  const racine = mkdtempSync(join(tmpdir(), 'jk-preuves-'));
  const r = await deposer(piece('p-fiche'), { racine, depot: new DepotPreuvesDisque(racine) });
  assert.equal(r.statut, 'ajoutee');
  if (r.statut !== 'ajoutee') return;
  const fiche = JSON.parse(readFileSync(join(racine, `${r.preuve.chemin}.json`), 'utf8'));
  assert.equal(fiche.sha256, r.preuve.sha256);
  assert.equal(fiche.observateur_code, 'OBS-7K2Q9M');
  assert.ok(existsSync(join(racine, '_index', 'collect', 'p-fiche')));
});

test('table evidences : fiche scellée, suppression seulement marquée et motivée', async () => {
  const racine = mkdtempSync(join(tmpdir(), 'jk-preuves-'));
  const db = await basePreuves();
  const r = await deposer(piece('p-scellee'), { racine, depot: new DepotPreuvesPostgres(db as unknown as Requeteur) });
  assert.equal(r.statut, 'ajoutee');

  await assert.rejects(db.query(`UPDATE evidences SET sha256 = '${'b'.repeat(64)}'`), /scellés/);
  await assert.rejects(db.query(`UPDATE evidences SET recue_le = now() - interval '1 day'`), /scellés/);
  await assert.rejects(db.query('DELETE FROM evidences'), /ne se supprime pas/);
  await assert.rejects(db.query('UPDATE evidences SET supprimee_le = now()'), /evidences_suppression_motivee/);
  await db.query("UPDATE evidences SET supprimee_le = now(), motif_suppression = 'conservation échue'");
  await assert.rejects(db.query("UPDATE evidences SET motif_suppression = 'autre'"), /déjà marquée supprimée/);

  const { rows } = await db.query<{ sha256: string; supprimee: boolean }>('SELECT sha256, supprimee_le IS NOT NULL AS supprimee FROM evidences');
  assert.deepEqual(rows, [{ sha256: empreinte(Buffer.from('faux jpeg')), supprimee: true }]);
  await db.close();
});

test('rôle jk_collecte : peut déposer une preuve, jamais la modifier, la supprimer ni lire son chemin', async () => {
  const racine = mkdtempSync(join(tmpdir(), 'jk-preuves-'));
  const db = await basePreuves();
  await db.exec(readFileSync(join(__dirname, '../../../infra/postgres/roles/jk_collecte.sql'), 'utf8').replace(':mdp', "'mot-de-passe-de-test'"));
  await db.exec('SET ROLE jk_collecte');
  const depot = new DepotPreuvesPostgres(db as unknown as Requeteur);

  assert.equal((await deposer(piece('p-role'), { racine, depot })).statut, 'ajoutee');
  assert.equal((await deposer(piece('p-role'), { racine, depot })).statut, 'deja_presente');
  assert.equal((await depot.verifier()).ok, true);
  await assert.rejects(db.query('SELECT chemin FROM evidences'), /permission denied/);
  await assert.rejects(db.query("UPDATE evidences SET supprimee_le = now(), motif_suppression = 'x'"), /permission denied/);
  await assert.rejects(db.query('DELETE FROM evidences'), /permission denied/);
  await db.close();
});

test('configuration : STOCKAGE_PREUVES suit le dépôt principal, valeur inconnue refusée, état de santé', async () => {
  const s = fauxServeurs();
  const nocodb = { JK_SECRET: SECRET_TEST, NOCODB_API_URL: 'http://localhost:8080/api', NOCODB_API_TOKEN: 't', PIECES_DIR: mkdtempSync(join(tmpdir(), 'jk-preuves-')) };
  const parDefaut = await configurerStockage(nocodb, { fetch: s.f });
  assert.equal(parDefaut.preuves.nom, 'nocodb', 'NocoDB par défaut, comme les signalements');
  assert.ok((await parDefaut.sante()).some((e) => e.nom === 'nocodb' && e.role === 'preuves' && e.ok));
  assert.equal((await configurerStockage({ ...nocodb, STOCKAGE_PREUVES: 'disque' }, { fetch: s.f })).preuves.nom, 'disque');
  const kobo = await configurerStockage({ STOCKAGE_SIGNALEMENTS: 'kobo', IDENTIFICATION: 'codes', KOBO_SUBMISSION_URL: 'https://kobo.test/s', KOBO_FORM_ID: 'f', KOBO_TOKEN: 'k' }, { fetch: s.f });
  assert.equal(kobo.preuves.nom, 'disque', 'avec Kobo, les pièces et leurs fiches restent sur notre serveur');
  await assert.rejects(configurerStockage({ ...nocodb, STOCKAGE_PREUVES: 'minio' }, { fetch: s.f }), /STOCKAGE_PREUVES inconnu/);

  const db = await basePreuves();
  const pg = await configurerStockage({ JK_SECRET: SECRET_TEST, STOCKAGE_SIGNALEMENTS: 'postgres' }, { fetch: s.f, requeteur: db as unknown as Requeteur });
  assert.equal(pg.preuves.nom, 'postgres');
  assert.ok((await pg.sante()).some((e) => e.role === 'preuves' && e.ok), 'le coffre apparaît dans l\'état de santé');
  await db.close();
});
