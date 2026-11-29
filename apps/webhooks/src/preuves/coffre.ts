// Coffre des preuves (outil M2) : point d'entrée unique pour déposer une pièce, quel que soit
// le canal (PWA C1 aujourd'hui, WhatsApp R1 et vocaux C6 ensuite).
//
// deposer() :
//   1. vérifie l'identifiant, le type et la taille de la pièce ;
//   2. reconnaît une pièce déjà reçue (renvoi après coupure du réseau) sans rien réécrire ;
//   3. calcule l'empreinte SHA-256 du fichier tel que reçu et note l'heure du serveur ;
//   4. écrit le fichier sous PIECES_DIR, sans jamais écraser un fichier existant ;
//   5. enregistre la fiche dans le dépôt (PostgreSQL ou disque).

import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Canal, DepotPreuves, Nature, Preuve, PreuveConnue } from './types';

export interface TypeAccepte {
  extension: string;
  nature: Nature;
  /** Taille maximale en octets. */
  tailleMax: number;
}

/** Types acceptés par défaut : les photos de la PWA (comportement historique de C1). */
export const TYPES_PAR_DEFAUT: Readonly<Record<string, TypeAccepte>> = {
  'image/jpeg': { extension: 'jpg', nature: 'photo', tailleMax: 3 * 1024 * 1024 },
  'image/png': { extension: 'png', nature: 'photo', tailleMax: 3 * 1024 * 1024 },
  'image/webp': { extension: 'webp', nature: 'photo', tailleMax: 3 * 1024 * 1024 },
};

export interface PieceADeposer {
  /** Signalement de rattachement (instanceID, ex. « uuid:… »). */
  instance_id: string;
  canal: Canal;
  piece_id: string;
  type_mime: string;
  contenu: Buffer;
  observateur_code?: string | null;
  appareil_id?: string | null;
}

export interface OptionsCoffre {
  /** Dossier racine des pièces (PIECES_DIR). */
  racine: string;
  depot: DepotPreuves;
  types?: Readonly<Record<string, TypeAccepte>>;
  maintenant?: () => number;
}

export type ResultatDepot =
  | { statut: 'ajoutee'; preuve: Preuve }
  | { statut: 'deja_presente'; preuve: PreuveConnue }
  | { statut: 'refusee'; raison: 'identifiant' | 'type' | 'taille' };

const ID_PIECE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const DOSSIER_SIGNALEMENT = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const DROITS_PIECE = 0o600;

export const empreinte = (contenu: Buffer): string => createHash('sha256').update(contenu).digest('hex');

export async function deposer(piece: PieceADeposer, o: OptionsCoffre): Promise<ResultatDepot> {
  // 1. Contrôles : rien n'est écrit pour une pièce refusée.
  const dossier = piece.instance_id.replace(/^uuid:/, '');
  if (!DOSSIER_SIGNALEMENT.test(dossier) || !ID_PIECE.test(piece.piece_id) || piece.piece_id.includes('..')) {
    return { statut: 'refusee', raison: 'identifiant' };
  }
  const type = (o.types ?? TYPES_PAR_DEFAUT)[piece.type_mime];
  if (!type) return { statut: 'refusee', raison: 'type' };
  if (!piece.contenu?.length || piece.contenu.length > type.tailleMax) return { statut: 'refusee', raison: 'taille' };

  // 2. Pièce déjà reçue : on renvoie sa fiche d'origine, sans rien réécrire.
  const connue = await o.depot.trouver(piece.canal, piece.piece_id);
  if (connue) return { statut: 'deja_presente', preuve: connue };

  // 3. Empreinte et heure du serveur (jamais celles déclarées par le téléphone).
  const sha256 = empreinte(piece.contenu);
  const recue_le = new Date(o.maintenant?.() ?? Date.now()).toISOString();
  const chemin = `${dossier}/${piece.piece_id}.${type.extension}`;

  // 4. Écriture exclusive : un fichier existant n'est jamais écrasé. S'il existe déjà
  //    (fiche perdue après une coupure), on ne l'accepte que s'il est identique.
  const fichier = join(o.racine, chemin);
  await mkdir(dirname(fichier), { recursive: true });
  try {
    await writeFile(fichier, piece.contenu, { flag: 'wx', mode: DROITS_PIECE });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    if (empreinte(await readFile(fichier)) !== sha256) throw new Error(`pièce ${piece.piece_id} : un fichier différent existe déjà`);
  }

  // 5. Fiche : le dépôt ne remplace jamais une fiche existante.
  const preuve: Preuve = {
    id: randomUUID(),
    instance_id: piece.instance_id,
    canal: piece.canal,
    piece_id: piece.piece_id,
    nature: type.nature,
    type_mime: piece.type_mime,
    taille: piece.contenu.length,
    sha256,
    chemin,
    observateur_code: piece.observateur_code ?? null,
    appareil_id: piece.appareil_id ?? null,
    recue_le,
  };
  if ((await o.depot.enregistrer(preuve)) === 'deja_presente') {
    // Envoi simultané de la même pièce : l'autre requête a enregistré la fiche la première.
    const premiere = await o.depot.trouver(piece.canal, piece.piece_id);
    if (premiere) return { statut: 'deja_presente', preuve: premiere };
  }
  return { statut: 'ajoutee', preuve };
}
