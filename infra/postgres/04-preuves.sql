-- =============================================================
-- Jokkoondiral – Coffre des preuves (outil M2)
-- =============================================================
-- Une ligne par pièce reçue (photo, vocal, vidéo, document), quel que
-- soit le canal (PWA C1, WhatsApp R1…). Le fichier reste sur le disque
-- du serveur (PIECES_DIR) ; la base garde sa fiche : empreinte SHA-256,
-- heure de réception serveur, observateur (pseudonyme), canal.
--
-- Valeur de preuve : une fois enregistrées, l'empreinte, l'heure de
-- réception et les autres champs d'origine ne peuvent plus changer
-- (déclencheur ci-dessous). Une pièce n'est jamais effacée de la table :
-- la purge la marque supprimée (supprimee_le, motif_suppression), ce que
-- le journal d'audit (M4) pourra tracer.
--
-- Pas de clé étrangère vers base_reports : selon STOCKAGE_SIGNALEMENTS,
-- le signalement peut vivre dans NocoDB ou Kobo, pas dans cette base.
-- Idempotent : peut être rejoué sur une base existante.
-- =============================================================

CREATE TABLE IF NOT EXISTS evidences (
    id                UUID PRIMARY KEY,
    -- Signalement auquel la pièce est rattachée (base_reports.instance_id).
    instance_id       VARCHAR(64)  NOT NULL,
    -- Canal de réception et identifiant de la pièce dans ce canal
    -- (X-Piece-Id de la PWA, identifiant du média WhatsApp…).
    canal             VARCHAR(20)  NOT NULL CHECK (canal IN ('collect', 'whatsapp', 'sms', 'telegram')),
    piece_id          VARCHAR(100) NOT NULL,
    nature            VARCHAR(20)  NOT NULL CHECK (nature IN ('photo', 'audio', 'video', 'document')),
    type_mime         VARCHAR(100) NOT NULL,
    taille            BIGINT       NOT NULL CHECK (taille > 0),
    -- Empreinte SHA-256 du fichier tel que reçu (64 caractères hexadécimaux minuscules).
    sha256            CHAR(64)     NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    -- Chemin relatif à PIECES_DIR. Jamais exposé : la lecture passe par un lien signé.
    chemin            TEXT         NOT NULL,
    -- Pseudonyme de l'observateur (OBS-XXXXXX) et téléphone émetteur : jamais de nom.
    observateur_code  VARCHAR(16),
    appareil_id       UUID,
    -- Heure de réception par le serveur (et non l'heure déclarée par le téléphone).
    recue_le          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Purge : la ligne reste, le fichier est effacé du disque.
    supprimee_le      TIMESTAMP WITH TIME ZONE,
    motif_suppression VARCHAR(100),
    CONSTRAINT evidences_piece_unique UNIQUE (canal, piece_id),
    CONSTRAINT evidences_suppression_motivee CHECK ((supprimee_le IS NULL) = (motif_suppression IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_evidences_instance ON evidences(instance_id);
CREATE INDEX IF NOT EXISTS idx_evidences_recue_le ON evidences(recue_le);
-- Retrouver une même image envoyée pour plusieurs signalements (recoupement M5, rumeurs M6).
CREATE INDEX IF NOT EXISTS idx_evidences_sha256 ON evidences(sha256);

-- Scellement : seuls supprimee_le et motif_suppression peuvent être renseignés, une seule fois.
CREATE OR REPLACE FUNCTION evidences_scellee() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'evidences : une preuve ne se supprime pas, elle se marque supprimée (supprimee_le)';
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.instance_id IS DISTINCT FROM OLD.instance_id
       OR NEW.canal IS DISTINCT FROM OLD.canal
       OR NEW.piece_id IS DISTINCT FROM OLD.piece_id
       OR NEW.nature IS DISTINCT FROM OLD.nature
       OR NEW.type_mime IS DISTINCT FROM OLD.type_mime
       OR NEW.taille IS DISTINCT FROM OLD.taille
       OR NEW.sha256 IS DISTINCT FROM OLD.sha256
       OR NEW.chemin IS DISTINCT FROM OLD.chemin
       OR NEW.observateur_code IS DISTINCT FROM OLD.observateur_code
       OR NEW.appareil_id IS DISTINCT FROM OLD.appareil_id
       OR NEW.recue_le IS DISTINCT FROM OLD.recue_le THEN
        RAISE EXCEPTION 'evidences : les champs d''origine d''une preuve sont scellés';
    END IF;
    IF OLD.supprimee_le IS NOT NULL THEN
        RAISE EXCEPTION 'evidences : preuve déjà marquée supprimée';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_evidences_scellee ON evidences;
CREATE TRIGGER trg_evidences_scellee
    BEFORE UPDATE OR DELETE ON evidences
    FOR EACH ROW EXECUTE FUNCTION evidences_scellee();

COMMENT ON TABLE evidences IS 'Coffre des preuves (M2) : fiche de chaque pièce reçue ; le fichier est sur le disque du serveur';
COMMENT ON COLUMN evidences.sha256 IS 'Empreinte SHA-256 du fichier reçu, scellée : permet de prouver qu''il n''a pas été modifié';
COMMENT ON COLUMN evidences.recue_le IS 'Heure de réception serveur, scellée';
COMMENT ON COLUMN evidences.chemin IS 'Chemin relatif à PIECES_DIR. Ne jamais exposer : lecture par lien signé uniquement';
COMMENT ON COLUMN evidences.observateur_code IS 'Pseudonyme de l''observateur (jamais son nom). Ne jamais exposer sur le site public.';
