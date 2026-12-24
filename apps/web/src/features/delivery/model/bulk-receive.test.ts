import { describe, expect, it } from "vitest";

import {
  outcomeOfReceive,
  receiveConfirmation,
  selectedBooksCount,
  settledByPreview,
} from "./bulk-receive";

describe("receiveConfirmation", () => {
  it("confirms only ready shipments and settles the rest before the write", () => {
    expect(
      receiveConfirmation([
        {
          activeBookCount: 2,
          contentsDigest: "digest-ready",
          label: "NP-1",
          shipmentId: "ready",
          status: "ready",
        },
        { label: "NP-2", shipmentId: "received", status: "already_received" },
        { label: "NP-3", shipmentId: "cancelled", status: "not_active" },
        { shipmentId: "gone", status: "unavailable" },
      ]),
    ).toEqual({
      excluded: [
        { id: "received", outcome: "already", proof: "response" },
        { id: "cancelled", outcome: "unavailable", proof: "response" },
        { id: "gone", outcome: "unavailable", proof: "response" },
      ],
      expectedContents: [{ contentsDigest: "digest-ready", shipmentId: "ready" }],
    });
  });
});

describe("outcomeOfReceive", () => {
  it("keeps changed contents apart from shipments that are already settled", () => {
    const { items } = outcomeOfReceive({
      receivedShipmentIds: ["received-now"],
      skipped: [
        { reason: "already_received", shipmentId: "received-before" },
        { reason: "contents_changed", shipmentId: "changed" },
        { reason: "not_active", shipmentId: "cancelled" },
        { reason: "not_found", shipmentId: "gone" },
      ],
    });

    expect(items.map(({ id, outcome }) => [id, outcome])).toEqual([
      ["received-now", "changed"],
      ["received-before", "already"],
      ["changed", "skipped"],
      ["cancelled", "unavailable"],
      ["gone", "unavailable"],
    ]);
  });
});

describe("settledByPreview", () => {
  it("does not read a still active shipment as proof that the receive failed", () => {
    expect(
      settledByPreview(
        [
          {
            activeBookCount: 1,
            contentsDigest: "digest",
            label: null,
            shipmentId: "active",
            status: "ready",
          },
        ],
        "readback",
      ),
    ).toEqual([]);
  });
});

describe("selectedBooksCount", () => {
  const shipments = [
    { activeItemsCount: 3, id: "a", label: "A", relatedIds: [] },
    { activeItemsCount: 1, id: "b", label: "B", relatedIds: [] },
  ];

  it("adds up the server counts of the selected shipments", () => {
    expect(selectedBooksCount({ selectedIds: ["a", "b"], shipments })).toBe(4);
  });

  it("knows no total once a selected shipment is outside the loaded list", () => {
    expect(selectedBooksCount({ selectedIds: ["a", "outside"], shipments })).toBeNull();
  });
});
