/**
 * Persistence boundary for raw file bytes. Keeping this separate from the
 * metadata repository lets the bytes live anywhere (local disk now, object
 * storage later) without the services or database layer caring.
 */
export interface FileStorage {
  /** Persist bytes and return the opaque key that addresses them. */
  save(data: ArrayBuffer | Uint8Array, extension: string): Promise<string>;

  /** Read bytes back by key. Returns null if the key is unknown. */
  read(key: string): Promise<ArrayBuffer | null>;

  /** Duplicate stored bytes, returning the new key. */
  copy(key: string): Promise<string>;

  /** Remove stored bytes. Missing keys are ignored. */
  delete(key: string): Promise<void>;
}
