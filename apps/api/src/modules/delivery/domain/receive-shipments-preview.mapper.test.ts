import { describe, expect, it } from "vitest";

import { toReceiveShipmentsPreview } from "./receive-shipments-preview.mapper.js";
import { digestShipmentContents } from "./shipment-contents-digest.js";

describe("toReceiveShipmentsPreview", () => {
  it("counts a book carried by two ready shipments once in the total", () => {
    const preview = toReceiveShipmentsPreview({
      items: [
        { bookId: "book-a", id: "item-1", shipmentId: "shipment-1" },
        { bookId: "book-b", id: "item-2", shipmentId: "shipment-1" },
        { bookId: "book-a", id: "item-3", shipmentId: "shipment-2" },
      ],
      requestedShipmentIds: ["shipment-2", "shipment-1"],
      shipments: [
        { id: "shipment-1", label: "NP-1", status: "ordered" },
        { id: "shipment-2", label: null, status: "in_transit" },
      ],
    });

    expect(preview).toMatchObject({
      activeBookCount: 2,
      eligibleShipmentCount: 2,
      items: [
        { activeBookCount: 1, shipmentId: "shipment-2" },
        { activeBookCount: 2, shipmentId: "shipment-1" },
      ],
    });
  });

  it("offers an active shipment without active books, as the receipt itself accepts it", () => {
    const preview = toReceiveShipmentsPreview({
      items: [],
      requestedShipmentIds: ["shipment-1"],
      shipments: [{ id: "shipment-1", label: "NP-1", status: "ordered" }],
    });

    expect(preview).toEqual({
      activeBookCount: 0,
      eligibleShipmentCount: 1,
      items: [
        {
          activeBookCount: 0,
          contentsDigest: digestShipmentContents({
            items: [],
            shipmentId: "shipment-1",
            status: "ordered",
          }),
          label: "NP-1",
          shipmentId: "shipment-1",
          status: "ready",
        },
      ],
    });
  });

  it("leaves the books of settled shipments out of the total", () => {
    const preview = toReceiveShipmentsPreview({
      items: [{ bookId: "book-a", id: "item-1", shipmentId: "shipment-1" }],
      requestedShipmentIds: ["shipment-1", "shipment-2", "shipment-3"],
      shipments: [
        { id: "shipment-1", label: "NP-1", status: "received" },
        { id: "shipment-2", label: "NP-2", status: "cancelled" },
      ],
    });

    expect(preview).toEqual({
      activeBookCount: 0,
      eligibleShipmentCount: 0,
      items: [
        { label: "NP-1", shipmentId: "shipment-1", status: "already_received" },
        { label: "NP-2", shipmentId: "shipment-2", status: "not_active" },
        { shipmentId: "shipment-3", status: "unavailable" },
      ],
    });
  });
});
