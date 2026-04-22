-- Add soft-delete support for tender documents
ALTER TABLE tender_documents
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

