-- =============================================================
-- Jokkoondiral – Vérification des signalements (outil M1)
-- =============================================================
-- Chaque décision de la coordination (vérifié, rejeté, remis à vérifier)
-- est ajoutée à l'historique, jamais écrasée : qui, quand, pourquoi.
-- Le statut courant reste dans base_reports.status (lu par la carte publique).
-- Idempotent : peut être rejoué sur une base existante.
-- =============================================================

CREATE TABLE IF NOT EXISTS decisions_signalement (
    id              BIGSERIAL PRIMARY KEY,
    signalement_id  INTEGER NOT NULL REFERENCES base_reports(id),
    compte_id       UUID REFERENCES comptes(id),
    statut          VARCHAR(20) NOT NULL CHECK (statut IN ('pending', 'verified', 'rejected')),
    -- Obligatoire pour un rejet (contrôlé par l'API) ; peut être lu par d'autres membres de l'équipe.
    motif           VARCHAR(500),
    -- Note interne de la coordination : jamais publiée.
    note            TEXT,
    quand           TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_decisions_signalement ON decisions_signalement(signalement_id, quand);

COMMENT ON TABLE decisions_signalement IS 'Historique des décisions de vérification (M1) : ajout seulement';
