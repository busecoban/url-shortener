import { isValidSlug } from "./validation";

const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const SLUG_LENGTH = 6;

// Bytes at or above this limit are skipped. 248 is the largest multiple of 62
// that fits in a byte, so `byte % 62` gives every character the same chance
// (no "modulo bias").
const BYTE_LIMIT = 256 - (256 % ALPHABET.length);

// Returns a random 6-character slug that is never a reserved slug.
// It does not check the database: the caller handles slugs that already exist.
export function generateSlug(): string {
  while (true) {
    const slug = randomString(SLUG_LENGTH);
    if (isValidSlug(slug)) {
      return slug;
    }
  }
}

function randomString(length: number): string {
  let result = "";
  const bytes = new Uint8Array(length * 2);
  while (result.length < length) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < BYTE_LIMIT && result.length < length) {
        result += ALPHABET[byte % ALPHABET.length];
      }
    }
  }
  return result;
}
