import { describe, expect, it } from "vitest";

import { fingerprintImpact } from "./impact-fingerprint.js";

describe("fingerprintImpact", () => {
  it("gives the same fingerprint regardless of key order", () => {
    const scope = { aliasCount: 2, factCount: 5, roleCount: 1 };
    const reversedScope = Object.fromEntries(Object.entries(scope).reverse());

    expect(Object.keys(reversedScope)).toEqual(["roleCount", "factCount", "aliasCount"]);
    expect(fingerprintImpact(reversedScope)).toBe(fingerprintImpact(scope));
  });

  it("changes when one count changes", () => {
    const before = fingerprintImpact({ bookLinksCount: 2, characterLinksCount: 3 });
    const after = fingerprintImpact({ bookLinksCount: 3, characterLinksCount: 3 });

    expect(after).not.toBe(before);
  });

  it("changes when the same values move to different keys", () => {
    const original = fingerprintImpact({ bookLinksCount: 2, characterLinksCount: 3 });
    const swapped = fingerprintImpact({ bookLinksCount: 3, characterLinksCount: 2 });

    expect(swapped).not.toBe(original);
  });

  it("changes when a key with a zero count is added", () => {
    const without = fingerprintImpact({ factCount: 1 });
    const withZero = fingerprintImpact({ factCount: 1, formCount: 0 });

    expect(withZero).not.toBe(without);
  });

  it("is a url-safe sha256 digest that fits the expectedImpact length limit", () => {
    const fingerprint = fingerprintImpact({ bookLinksCount: 2, characterLinksCount: 3 });

    expect(fingerprint).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("is stable across calls with equal input", () => {
    expect(fingerprintImpact({ factCount: 4 })).toBe(fingerprintImpact({ factCount: 4 }));
  });
});
