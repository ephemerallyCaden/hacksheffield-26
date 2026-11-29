-- The FindResult returned for a find (#18), so a repeated clientId gets the same answer back.
-- Null while the snapshot is still developing: a retry identifies it again.

alter table finds add column result jsonb;
