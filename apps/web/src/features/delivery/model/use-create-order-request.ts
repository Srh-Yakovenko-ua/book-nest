"use client";

import { useQueryState } from "nuqs";
import { useEffect } from "react";

import type { CollectionPresence } from "@/lib/collection-presence";

import { DELIVERY_CREATE_ORDER } from "./create-order-request";

export function useCreateOrderRequest(orderablePresence: CollectionPresence) {
  const [requested, setRequested] = useQueryState(
    DELIVERY_CREATE_ORDER.urlKey,
    DELIVERY_CREATE_ORDER.parser,
  );
  const isRequested = requested !== null;
  const hasOrderableBooks = orderablePresence.kind === "ready" && orderablePresence.total > 0;
  const isUnfulfillable = isRequested && orderablePresence.kind !== "pending" && !hasOrderableBooks;

  useEffect(() => {
    if (isUnfulfillable) void setRequested(null);
  }, [isUnfulfillable, setRequested]);

  return {
    dismiss: () => {
      if (isRequested) void setRequested(null);
    },
    isOpen: isRequested && hasOrderableBooks,
  };
}
