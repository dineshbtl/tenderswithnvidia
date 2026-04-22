-- Add document_type column to tender_documents for corrigendum/addendum tracking
ALTER TABLE tender_documents
ADD COLUMN IF NOT EXISTS document_type TEXT DEFAULT 'original'
CHECK (document_type IN ('original', 'corrigendum'));
