// Domain-level errors. Carry meaning, not HTTP concerns.

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** A referenced material id does not exist in the catalog. */
export class MaterialNotFoundError extends DomainError {
  constructor(public readonly materialId: string) {
    super(`Material not found: ${materialId}`);
  }
}

/** A referenced region id does not exist in the project. */
export class RegionNotFoundError extends DomainError {
  constructor(public readonly regionId: string) {
    super(`Region not found: ${regionId}`);
  }
}

/** The assignment violates a business rule (wrong surface, missing measurement). */
export class InvalidAssignmentError extends DomainError {}
