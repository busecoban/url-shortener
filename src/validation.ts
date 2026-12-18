// Input validation for creating links (see SPEC.md "Validation rules").

// Paths the app uses itself. A link with one of these slugs could never be opened.
export const RESERVED_SLUGS: readonly string[] = ["admin", "api", "assets", "favicon.ico", "health"];

const SLUG_PATTERN = /^[a-zA-Z0-9_-]{1,32}$/;

// True if value is an absolute http or https URL.
export function isValidUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === "http:" || url.protocol === "https:";
}

// True if value has the allowed format and is not reserved (reserved check ignores case).
export function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value) && !RESERVED_SLUGS.includes(value.toLowerCase());
}
