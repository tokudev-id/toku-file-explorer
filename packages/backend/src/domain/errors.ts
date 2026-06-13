/** Base class for errors that carry a stable, client-facing code. */
export abstract class DomainError extends Error {
  abstract readonly code: string;
}

/** Raised when a requested resource does not exist. */
export class NotFoundError extends DomainError {
  readonly code = "NOT_FOUND";
  constructor(resource: string, id: number | string) {
    super(`${resource} ${id} was not found`);
    this.name = "NotFoundError";
  }
}

/** Raised when a request is structurally valid but semantically invalid. */
export class ValidationError extends DomainError {
  readonly code = "VALIDATION_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

/** Raised when an operation would collide with existing data (e.g. a name clash). */
export class ConflictError extends DomainError {
  readonly code = "CONFLICT";
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}
