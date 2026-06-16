/**
 * Reads and validates process configuration once, at startup.
 *
 * Failing fast here means the rest of the codebase can treat configuration as
 * present and well-formed instead of defensively re-checking it.
 */

import { isAbsolute, resolve } from "node:path";

// The backend package root (this file is at src/infrastructure/config/env.ts),
// used to anchor a relative STORAGE_DIR so the location is the same no matter
// which directory the process is started from.
const PACKAGE_ROOT = resolve(import.meta.dir, "../../..");

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be a number, got: ${raw}`);
  }
  return parsed;
}

export interface AppConfig {
  databaseUrl: string;
  port: number;
  corsOrigin: string;
  storageDir: string;
}

export function loadConfig(): AppConfig {
  return {
    databaseUrl: required("DATABASE_URL"),
    port: optionalNumber("PORT", 3000),
    corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
    storageDir: resolveStorageDir(process.env.STORAGE_DIR ?? "storage"),
  };
}

function resolveStorageDir(dir: string): string {
  return isAbsolute(dir) ? dir : resolve(PACKAGE_ROOT, dir);
}
