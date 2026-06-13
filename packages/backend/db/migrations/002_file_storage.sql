-- Real file uploads need somewhere to record where the bytes live on disk.
-- storage_key is the opaque on-disk filename; NULL means a metadata-only row
-- (for example the seeded sample files, which have no bytes behind them).
ALTER TABLE files ADD COLUMN IF NOT EXISTS storage_key TEXT;
