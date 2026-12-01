-- =============================================================
-- Jokkoondiral – Rôles et super admin unique (outil S1)
-- =============================================================
-- Rôles : admin (super admin, un seul actif), coordinateur, moderateur, lecteur.
-- Droits de chaque rôle : packages/shared/src/roles.ts (ADR-0014).
-- Idempotent : peut être rejoué sur une base existante.
-- =============================================================

ALTER TABLE comptes DROP CONSTRAINT IF EXISTS comptes_role_check;
ALTER TABLE comptes ADD CONSTRAINT comptes_role_check
    CHECK (role IN ('admin', 'coordinateur', 'moderateur', 'lecteur'));

-- Mot de passe temporaire (créé ou réinitialisé par le super admin) : à changer à la connexion.
ALTER TABLE comptes ADD COLUMN IF NOT EXISTS doit_changer_mdp BOOLEAN NOT NULL DEFAULT false;

-- Installations existantes : un seul super admin. On garde l'admin actif le plus ancien.
UPDATE comptes SET role = 'coordinateur'
 WHERE role = 'admin'
   AND id IS DISTINCT FROM (SELECT id FROM comptes WHERE role = 'admin' AND actif ORDER BY cree_le, email LIMIT 1);

-- Garantie en base : jamais deux admins actifs. Vérifiée en fin d'instruction (DEFERRABLE),
-- ce qui permet de transférer le rôle en une seule requête.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'comptes_un_seul_admin') THEN
    ALTER TABLE comptes ADD CONSTRAINT comptes_un_seul_admin
      EXCLUDE USING btree (role WITH =) WHERE (role = 'admin' AND actif) DEFERRABLE INITIALLY DEFERRED;
  END IF;
END $$;

COMMENT ON COLUMN comptes.role IS 'admin (super admin unique), coordinateur, moderateur, lecteur : voir packages/shared/src/roles.ts';
