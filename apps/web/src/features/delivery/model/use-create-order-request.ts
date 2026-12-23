"use client";

import { useQueryState } from "nuqs";
import { useEffect, useState } from "react";

import type { CollectionPresence } from "@/lib/collection-presence";

import { DELIVERY_CREATE_ORDER } from "./create-order-request";

export function useCreateOrderRequest(orderablePresence: CollectionPresence) {
  const [requested, setRequested] = useQueryState(
    DELIVERY_CREATE_ORDER.urlKey,
    DELIVERY_CREATE_ORDER.parser,
  );
  const [isOpen, setOpen] = useState(false);
  const isRequested = requested !== null;
  const hasOrderableBooks = orderablePresence.kind === "ready" && orderablePresence.total > 0;
  const isAnswered = isRequested && orderablePresence.kind !== "pending";

  if (isRequested && hasOrderableBooks && !isOpen) setOpen(true);

  useEffect(() => {
    if (isAnswered) void setRequested(null);
  }, [isAnswered, setRequested]);

  return { dismiss: () => setOpen(false), isOpen };
}
