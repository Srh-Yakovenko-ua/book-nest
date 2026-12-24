import { describe, expect, it } from "vitest";

import { digestShipmentContents } from "./shipment-contents-digest.js";

const FIRST = { bookId: "book-a", id: "item-1" };
const SECOND = { bookId: "book-b", id: "item-2" };

const CONTENTS = {
  items: [FIRST, SECOND],
  shipmentId: "shipment-1",
  status: "in_transit",
} as const;

describe("digestShipmentContents", () => {
  it("ignores the order in which the items were read", () => {
    expect(digestShipmentContents({ ...CONTENTS, items: [SECOND, FIRST] })).toBe(
      digestShipmentContents(CONTENTS),
    );
  });

  it.each([
    { change: "the status", contents: { ...CONTENTS, status: "ready_for_pickup" as const } },
    { change: "the shipment", contents: { ...CONTENTS, shipmentId: "shipment-2" } },
    { change: "a removed item", contents: { ...CONTENTS, items: [FIRST] } },
    {
      change: "an added item",
      contents: { ...CONTENTS, items: [FIRST, SECOND, { bookId: "book-c", id: "item-3" }] },
    },
    {
      change: "the book of an item",
      contents: { ...CONTENTS, items: [FIRST, { ...SECOND, bookId: "book-c" }] },
    },
  ])("changes with $change", ({ contents }) => {
    expect(digestShipmentContents(contents)).not.toBe(digestShipmentContents(CONTENTS));
  });

  it("digests an empty shipment", () => {
    expect(digestShipmentContents({ ...CONTENTS, items: [] })).toMatch(/^[\w-]{43}$/);
  });
});
