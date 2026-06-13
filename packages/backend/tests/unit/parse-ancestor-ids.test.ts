import { describe, expect, it } from "bun:test";
import { parseAncestorIds } from "../../src/infrastructure/persistence/postgres-folder-repository";

describe("parseAncestorIds", () => {
  it("returns ancestor ids in root-first order, excluding self", () => {
    expect(parseAncestorIds("/1/2/3/", 3)).toEqual([1, 2]);
  });

  it("returns an empty array for a root folder", () => {
    expect(parseAncestorIds("/1/", 1)).toEqual([]);
  });

  it("handles deep paths", () => {
    expect(parseAncestorIds("/9/10/11/12/13/", 13)).toEqual([9, 10, 11, 12]);
  });
});
