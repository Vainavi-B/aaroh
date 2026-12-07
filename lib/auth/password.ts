import bcrypt from "bcryptjs";

const BCRYPT_COST = 12;
const MAX_PASSWORD_BYTES = 72;
// This cost-12 hash uses a discarded random value for unknown-account compares.
const DUMMY_PASSWORD_HASH =
  "$2b$12$gQFvVpicZm89xyDZxsuQV.MRRuMzHzsn3pcMzf8eLnVNA9kTPJp96";

export async function hashPassword(password: string): Promise<string> {
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    throw new RangeError("Password must be at most 72 bytes when encoded as UTF-8.");
  }

  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
}

export function getDummyPasswordHash(): string {
  return DUMMY_PASSWORD_HASH;
}
