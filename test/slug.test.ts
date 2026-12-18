import { afterEach, describe, expect, it, vi } from "vitest";
import { generateSlug } from "../src/slug";
import { isValidSlug } from "../src/validation";

// Makes crypto.getRandomValues return the given byte sequences, one per call.
function mockRandomBytes(...calls: number[][]) {
  const spy = vi.spyOn(crypto, "getRandomValues");
  for (const bytes of calls) {
    spy.mockImplementationOnce(<T extends ArrayBufferView | null>(array: T): T => {
      const target = array as unknown as Uint8Array;
      target.fill(0);
      target.set(bytes.slice(0, target.length));
      return array;
    });
  }
}

describe("generateSlug", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 6 characters from a-z, A-Z and 0-9", () => {
    for (let i = 0; i < 100; i++) {
      const slug = generateSlug();
      expect(slug).toMatch(/^[a-zA-Z0-9]{6}$/);
      expect(isValidSlug(slug)).toBe(true);
    }
  });

  // Random by nature: the chance of a repeat in 1000 slugs is about 1 in 100,000.
  it("does not repeat slugs across 1000 calls", () => {
    const slugs = new Set(Array.from({ length: 1000 }, () => generateSlug()));
    expect(slugs.size).toBe(1000);
  });

  it("maps random bytes to the alphabet", () => {
    // 0 → a, 25 → z, 26 → A, 51 → Z, 52 → 0, 61 → 9
    mockRandomBytes([0, 25, 26, 51, 52, 61]);
    expect(generateSlug()).toBe("azAZ09");
  });

  it("skips bytes of 248 and above to avoid modulo bias", () => {
    mockRandomBytes([248, 255, 1, 2, 3, 4, 5, 6]);
    expect(generateSlug()).toBe("bcdefg");
  });

  it("draws more bytes when too many are skipped", () => {
    mockRandomBytes([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 1, 2], [3, 4, 5, 6]);
    expect(generateSlug()).toBe("bcdefg");
  });

  it("generates again when the result is a reserved slug", () => {
    // a=0, s=18, e=4, t=19 → "assets", which is reserved
    mockRandomBytes([0, 18, 18, 4, 19, 18], [7, 4, 11, 11, 14, 0]);
    expect(generateSlug()).toBe("helloa");
  });
});
