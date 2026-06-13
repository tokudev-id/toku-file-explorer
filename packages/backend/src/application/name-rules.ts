import { ValidationError } from "../domain/errors";

/** Trim and validate a folder or file name, rejecting empty or unsafe values. */
export function normalizeName(raw: string): string {
  const name = raw.trim();
  if (name.length === 0 || name.length > 255) {
    throw new ValidationError("Name must be between 1 and 255 characters");
  }
  if (name.includes("/")) {
    throw new ValidationError("Name must not contain a slash");
  }
  return name;
}

/**
 * Produce a name that does not collide, appending " (copy)", " (copy 2)", and so
 * on. Keeps the file extension intact, so "report.pdf" becomes
 * "report (copy).pdf". Used when copying or uploading into a folder that
 * already holds the name.
 */
export async function uniqueName(
  base: string,
  exists: (candidate: string) => Promise<boolean>,
): Promise<string> {
  if (!(await exists(base))) return base;

  const dot = base.lastIndexOf(".");
  const hasExtension = dot > 0;
  const stem = hasExtension ? base.slice(0, dot) : base;
  const extension = hasExtension ? base.slice(dot) : "";

  for (let attempt = 1; ; attempt += 1) {
    const suffix = attempt === 1 ? " (copy)" : ` (copy ${attempt})`;
    const candidate = `${stem}${suffix}${extension}`;
    if (!(await exists(candidate))) return candidate;
  }
}
