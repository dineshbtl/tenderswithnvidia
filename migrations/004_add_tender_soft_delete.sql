-- Add soft-delete support for tenders (row-level archive)
ALTER TABLE tenders
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS tenders_deleted_at_idx ON tenders (deleted_at);

