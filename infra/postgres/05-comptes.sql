-- =============================================================
-- Jokkoondiral – Comptes de la coordination (outils S1, R5)
-- =============================================================
-- Comptes nominatifs pour le dashboard (apps/dashboard) : remplacent,
-- pour la gestion des observateurs, le secret partagé JK_WEBHOOK_SECRET.
-- Mots de passe hachés (scrypt), sessions dont seule l'empreinte est
-- gardée, journal de chaque action (qui, quoi, quand).
-- Idempotent : peut être rejoué sur une base existante.
-- =============================================================

CREATE TABLE IF NOT EXISTS comptes (
    id                  UUID PRIMARY KEY,
    email               VARCHAR(255) NOT NULL UNIQUE,
    -- scrypt$N$r$p$sel$empreinte : le mot de passe n'est jamais stocké.
    hash_mdp            TEXT NOT NULL,
    role                VARCHAR(20) NOT NULL DEFAULT 'coordinateur' CHECK (role IN ('admin', 'coordinateur')),
    actif               BOOLEAN NOT NULL DEFAULT true,
    cree_le             TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    derniere_connexion  TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS sessions (
    -- SHA-256 du jeton remis dans le cookie : le jeton n'est jamais stocké.
    empreinte   CHAR(64) PRIMARY KEY,
    compte_id   UUID NOT NULL REFERENCES comptes(id),
    cree_le     TIMESTAMP WITH TIME ZONE NOT NULL,
    expire_le   TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_compte ON sessions(compte_id);

CREATE TABLE IF NOT EXISTS journal_admin (
    id          BIGSERIAL PRIMARY KEY,
    compte_id   UUID REFERENCES comptes(id),
    -- ex. observateur.creer, observateur.desactiver, appareil.revoquer, connexion.echec
    action      VARCHAR(50) NOT NULL,
    -- Pseudonyme ou identifiant technique concerné : jamais de numéro ni de nom.
    cible       VARCHAR(100),
    quand       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_journal_quand ON journal_admin(quand);

COMMENT ON TABLE comptes IS 'Comptes de la coordination (dashboard). Créer avec pnpm comptes ajouter.';
COMMENT ON TABLE journal_admin IS 'Trace des actions faites depuis le dashboard : qui, quoi, quand';
