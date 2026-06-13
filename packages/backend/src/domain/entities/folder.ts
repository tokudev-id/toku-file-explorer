/**
 * A folder in the hierarchy.
 *
 * `path` is the chain of ancestor ids (e.g. '/3/9/27/') and `hasChildren` is a
 * read projection the listing queries compute so the UI can render an expand
 * affordance without fetching a level it may never open.
 */
export interface Folder {
  id: number;
  parentId: number | null;
  name: string;
  path: string;
  depth: number;
  hasChildren: boolean;
}
