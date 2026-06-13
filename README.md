# Infokes Explorer

A Windows Explorer style folder browser. The page is split into two panels: the
left panel holds the folder tree, the right panel shows the direct contents
(subfolders and files) of the folder selected on the left.

The folder hierarchy is unbounded in both breadth and depth. On load the
frontend requests the complete folder structure and shows every folder in the
left panel; performance is kept flat as the tree grows through a single
set-based query and virtualised rendering (see Architecture below).

## Stack

| Layer    | Choice                                            |
| -------- | ------------------------------------------------- |
| Runtime  | Bun                                               |
| Database | PostgreSQL                                        |
| Backend  | Elysia + TypeScript, hexagonal architecture       |
| Frontend | Vue 3 (Composition API) + Vite, Naive UI          |
| Monorepo | Bun workspaces                                    |

## Repository layout

```
infokes/
  packages/
    shared/     API contracts shared by backend and frontend
    backend/    Elysia API (domain / application / infrastructure / interfaces)
    frontend/   Vue 3 single-page app
  docker-compose.yml   Optional PostgreSQL container
  .env.example         Configuration template
```

## Prerequisites

- Bun 1.2 or newer
- PostgreSQL 14 or newer (the schema uses the `pg_trgm` extension, which ships
  with a standard PostgreSQL install)

## Setup

1. Install dependencies from the repository root:

   ```
   bun install
   ```

2. Create the configuration file and adjust the connection strings:

   ```
   cp .env.example .env
   ```

   If you prefer a containerised database, start one with
   `docker compose up -d` and point `DATABASE_URL` at it. Otherwise use an
   existing local PostgreSQL instance and create the databases:

   ```
   createdb infokes_explorer
   createdb infokes_explorer_test
   ```

3. Apply the schema and seed sample data:

   ```
   bun run db:migrate
   bun run db:seed
   ```

   To populate a large tree for scale testing, set the number of synthetic
   folders before seeding:

   ```
   SEED_GENERATED_FOLDERS=200000 bun run db:seed
   ```

## Running

```
bun run dev:backend     # API on http://localhost:3000  (docs at /docs)
bun run dev:frontend    # App on http://localhost:5173
```

## API

All routes are versioned under `/api/v1` and follow REST conventions. An
interactive Swagger document is served at `/docs`.

| Method | Path                          | Description                                   |
| ------ | ----------------------------- | --------------------------------------------- |
| GET    | `/folders/tree`               | The complete folder structure, flat           |
| GET    | `/folders`                    | Root folders                                  |
| GET    | `/folders?parentId=:id`       | Direct subfolders of a folder                 |
| GET    | `/folders/:id`                | A single folder                               |
| GET    | `/folders/:id/contents`       | Subfolders and files for the right panel      |
| GET    | `/folders/:id/files`          | Files in a folder                             |
| GET    | `/folders/search?q=:term`     | Folder search, with the ancestor path of each hit |
| POST   | `/folders`                    | Create a folder                               |
| PATCH  | `/folders/:id`                | Rename and/or move a folder                   |
| POST   | `/folders/:id/copy`           | Copy a folder and its subtree                 |
| DELETE | `/folders/:id`                | Delete a folder and its contents              |
| POST   | `/folders/:id/files`          | Upload a file (multipart)                     |
| GET    | `/files/:id/download`         | Download a file's bytes                       |
| PATCH  | `/files/:id`                  | Rename and/or move a file                     |
| POST   | `/files/:id/copy`             | Copy a file into a folder                     |
| DELETE | `/files/:id`                  | Delete a file                                 |

List responses use a `{ data, meta }` envelope where `meta` carries
`{ total, limit, offset }`. Single resources use `{ data }`. Errors use
`{ error: { code, message } }`.

## Testing

```
bun run --cwd packages/backend test               # unit + integration
bun run --cwd packages/frontend test              # component and composable units
bun run --cwd packages/frontend test:e2e          # Playwright end-to-end
```

The backend integration suite runs against `TEST_DATABASE_URL`; it migrates and
seeds a deterministic fixture itself, and skips automatically if the variable is
unset. The end-to-end suite boots both servers and needs the Chromium browser:

```
bunx --cwd packages/frontend playwright install chromium
```

## Architecture and design decisions

### Hexagonal backend

The backend is organised in concentric layers so business rules never depend on
delivery or storage details:

- `domain` holds entities and the repository ports (interfaces). It depends on
  nothing.
- `application` holds the services that implement the use cases. They depend
  only on the ports.
- `infrastructure` implements the ports against PostgreSQL and reads
  configuration.
- `interfaces/http` adapts HTTP to the services and maps entities to DTOs.

`container.ts` is the single composition root where concrete implementations are
wired to their abstractions. Because the service depends on interfaces, it is
unit-tested against in-memory fakes with no database involved, and the storage
engine could be replaced without touching a single use case. This is also where
the SOLID principles show up most directly: each class has one responsibility,
the service is open for new repository implementations but closed for
modification, and high-level policy depends on abstractions rather than on
PostgreSQL.

### Data structure and algorithm

The hierarchy is stored as an **adjacency list** (`folders.parent_id`). This
keeps writes trivial and lets the tree fetch exactly one level with an indexed
`WHERE parent_id = $1`, which is the operation the left panel performs on every
expand.

Two derived columns make the harder operations cheap:

- A **materialised path** (`/3/9/27/`, the chain of ancestor ids) is maintained
  by a trigger on insert. Extracting a folder's ancestors is then a string split
  rather than a recursive walk, which is what lets a search result expand the
  tree straight to the match.
- A **trigram GIN index** (`pg_trgm`) on the folder name keeps case-insensitive
  substring search fast as the table grows, instead of degrading to a sequential
  scan.

Each listing query also reports `hasChildren` via an `EXISTS` subquery so the UI
can draw an expand affordance for a folder without fetching a level the user may
never open.

### Loading the complete structure with good performance

The brief requires the complete folder structure on the left panel on load. The
challenge is doing that without the cost growing with the size of the tree. It
is handled in three parts:

1. **One query, not N.** `GET /folders/tree` returns every folder in a single
   request. `hasChildren` is computed set-based with one hash semi-join against
   the distinct parent ids, so the database does a single pass rather than a
   correlated subquery per row. Only the four fields the tree needs are sent.
2. **O(n) assembly.** The flat list is turned into the tree in one linear pass
   on the client, and expand/collapse is then a pure in-memory toggle with no
   further network traffic.
3. **Virtualised rendering.** The left panel only renders the rows inside the
   viewport. Whether the tree shows twenty folders or a hundred thousand, the
   DOM holds the same handful of rows, so scrolling and toggling stay smooth.

Measured on a seeded tree of roughly 100,000 folders on a laptop: the tree query
executes in about 100 ms, the endpoint responds in about 170 ms, and folder
search returns in around 10 ms thanks to the trigram index. Every access path is
indexed (`parent_id`, the path prefix for subtrees, the trigram index for
search), the per-folder endpoints are paginated with a capped page size, and the
API is stateless with a pooled database driver, so instances scale horizontally.

For datasets large enough that shipping the entire tree in one payload becomes
the bottleneck, the same components support lazy, per-level loading without
changing the UI; the full-tree endpoint is the right default for the data sizes
this exercise targets.

### File and folder operations

Beyond browsing, the explorer is a working file manager: create, rename, move,
copy, and delete folders, and upload, download, rename, move, copy, and delete
files. The UI exposes these through a toolbar, a right-click context menu,
copy/cut/paste, and drag-and-drop onto folders.

A few correctness details worth calling out:

- **Move rewrites the subtree path.** Reparenting a folder updates the
  materialised path and depth of the folder and every descendant in one
  statement, inside a transaction, and is refused if the destination is the
  folder itself or one of its descendants.
- **Copy duplicates the subtree and the bytes.** Copying clones every folder in
  the subtree and re-homes an independent copy of each file's bytes, so the copy
  shares nothing with the original.
- **Bytes live behind a port.** File contents go through a `FileStorage`
  interface implemented today by local disk; deleting a folder removes the bytes
  of every file beneath it before the cascading row delete. Swapping in object
  storage later means one new adapter, no service changes.
- **Name clashes** return `409` for explicit create/rename/move, while copy and
  upload auto-suffix (`report (copy).pdf`).

## How the assessment criteria are addressed

- Files in the right panel, with human-readable sizes.
- Openable and closable folders in the left panel, with expand-all and
  collapse-all.
- Scalable design: single set-based tree query, O(n) assembly, virtualised
  rendering, indexed access paths, pagination, connection pooling.
- Search, with the ancestor path returned so the tree can reveal the match.
- UI components via Naive UI for input primitives; the tree itself is built from
  scratch.
- Hexagonal architecture with explicit service and repository layers.
- SOLID principles throughout the backend.
- Unit tests (services, composables), component tests (Vue), integration tests
  (API against a real database), and end-to-end tests (Playwright).
- REST conventions: versioning, correct methods, consistent resource naming.
- Bun runtime, Elysia framework, and a Bun-workspaces monorepo.
```
