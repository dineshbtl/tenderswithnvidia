-- Activity / audit log for all user actions in the system.
-- Run once against your Supabase project: Supabase Studio → SQL Editor → Paste & Run
-- or: supabase db push (if using local CLI)

CREATE TABLE IF NOT EXISTS activity_log (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  action      TEXT        NOT NULL,                  -- e.g. "tender_analyzed", "eligibility_checked"
  entity_type TEXT,                                  -- e.g. "tender", "company_document"
  entity_id   UUID,                                  -- FK to the relevant row (no hard FK so it survives deletes)
  metadata    JSONB       DEFAULT '{}',              -- free-form extra data (file names, verdict, etc.)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for fast per-user feed and per-entity history
CREATE INDEX IF NOT EXISTS activity_log_user_id_idx    ON activity_log (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activity_log_entity_idx     ON activity_log (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activity_log_action_idx     ON activity_log (action, created_at DESC);

-- RLS: users see only their own rows; service role sees all
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert their own activity"
  ON activity_log FOR INSERT
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "Users can view their own activity"
  ON activity_log FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);
