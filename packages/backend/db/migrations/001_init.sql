-- Folder hierarchy and files.
--
-- Design notes
-- ------------
-- The hierarchy is stored as an adjacency list (folders.parent_id). That keeps
-- writes trivial and lets the tree lazy-load one level at a time with an
-- indexed `WHERE parent_id = $1`, which is what keeps the left panel cheap when
-- there are millions of folders.
--
-- A denormalised `path` (the chain of ancestor ids, e.g. '/3/9/27/') is
-- maintained by a trigger. It gives two things for free:
--   * O(1) ancestor extraction so a search hit can reveal itself in the tree
--     without a recursive walk.
--   * subtree queries via a `path LIKE '/3/9/%'` prefix match.
--
-- Search uses a pg_trgm GIN index so case-insensitive substring matching stays
-- fast as the table grows instead of degrading to a sequential scan.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS folders (
    id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_id  INTEGER REFERENCES folders (id) ON DELETE CASCADE,
    name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 255),
    path       TEXT NOT NULL DEFAULT '',
    depth      INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS files (
    id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    folder_id  INTEGER NOT NULL REFERENCES folders (id) ON DELETE CASCADE,
    name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 255),
    size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
    mime_type  TEXT NOT NULL DEFAULT 'application/octet-stream',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sibling names are unique within a parent, mirroring a real filesystem.
-- A partial unique index is used because NULL parent_id (roots) needs its own
-- uniqueness rule that a plain UNIQUE constraint would not enforce.
CREATE UNIQUE INDEX IF NOT EXISTS folders_unique_child_name
    ON folders (parent_id, name) WHERE parent_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS folders_unique_root_name
    ON folders (name) WHERE parent_id IS NULL;

CREATE INDEX IF NOT EXISTS folders_parent_id_idx ON folders (parent_id);
CREATE INDEX IF NOT EXISTS folders_path_idx ON folders (path text_pattern_ops);
CREATE INDEX IF NOT EXISTS folders_name_trgm_idx ON folders USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS files_folder_id_idx ON files (folder_id);

-- Maintain folders.path and folders.depth on insert.
-- Identity values are populated before BEFORE-INSERT triggers run, so NEW.id is
-- already available here.
CREATE OR REPLACE FUNCTION folders_set_path() RETURNS trigger AS $$
DECLARE
    parent_path TEXT;
BEGIN
    IF NEW.parent_id IS NULL THEN
        NEW.path := '/' || NEW.id || '/';
        NEW.depth := 0;
    ELSE
        SELECT path INTO parent_path FROM folders WHERE id = NEW.parent_id;
        IF parent_path IS NULL THEN
            RAISE EXCEPTION 'parent folder % does not exist', NEW.parent_id;
        END IF;
        NEW.path := parent_path || NEW.id || '/';
        NEW.depth := (length(NEW.path) - length(replace(NEW.path, '/', ''))) - 2;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS folders_set_path_trg ON folders;
CREATE TRIGGER folders_set_path_trg
    BEFORE INSERT ON folders
    FOR EACH ROW EXECUTE FUNCTION folders_set_path();
