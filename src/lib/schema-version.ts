/**
 * The version of a stored document's data model, as `major.minor.patch`. A major version that an app doesn't know
 * yet means the document holds data that app can't read correctly, so it must not write the document.
 */
export interface SchemaVersion {
  major: number
  minor: number
  patch: number
}

/** What a document stamped before versions existed reads as. */
export const UNVERSIONED = "0.0.0"

const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/

// unknown: a stored document can hold anything in the field, or nothing
/** A stored version, or {@link UNVERSIONED} for one that is missing or isn't `major.minor.patch`. */
export function parseSchemaVersion(value: unknown): string {
  return typeof value === "string" && SEMVER_PATTERN.test(value) ? value : UNVERSIONED
}

function parts(version: string): SchemaVersion {
  const [, major, minor, patch] = SEMVER_PATTERN.exec(version) ?? [null, "0", "0", "0"]
  return { major: Number(major), minor: Number(minor), patch: Number(patch) }
}

/** Negative when `a` is older than `b`, positive when newer, 0 when the same. */
export function compareSchemaVersions(a: string, b: string): number {
  const x = parts(a)
  const y = parts(b)
  return x.major - y.major || x.minor - y.minor || x.patch - y.patch
}

/** Whether a document stamped `stored` was written by an app with a major version newer than `current`. */
export function isNewerMajor(stored: string, current: string): boolean {
  return parts(stored).major > parts(current).major
}
