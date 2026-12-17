"use client";

import type {
  InTransitAttention,
  InTransitAttentionReason,
  InTransitImpact,
  Nullable,
} from "@app/shared";

import { useTranslations } from "next-intl";

import type { DeliveryNextShipmentCardModel } from "../model/next-shipment-card";

import { DeliveryAttentionBlock } from "./delivery-attention-block";
import { DeliveryImpactBlock } from "./delivery-impact-block";
import { DeliveryNextShipmentCard } from "./delivery-next-shipment-card";

export type InTransitSidebarSummary =
  | {
      attention: readonly InTransitAttention[];
      kind: "ready";
      nextShipment: Nullable<DeliveryNextShipmentCardModel>;
    }
  | { kind: "loading" }
  | { kind: "unavailable" };

type DeliveryInTransitSidebarProps = {
  activeAttentionReason: Nullable<InTransitAttentionReason>;
  impact: readonly InTransitImpact[];
  onAttentionSelect: (reason: InTransitAttentionReason) => void;
  onRevealNextShipment: () => void;
  revealResetsFilters: boolean;
  summary: InTransitSidebarSummary;
};

export function DeliveryInTransitSidebar({
  activeAttentionReason,
  impact,
  onAttentionSelect,
  onRevealNextShipment,
  revealResetsFilters,
  summary,
}: DeliveryInTransitSidebarProps) {
  const t = useTranslations("delivery.sidebar");

  return (
    <aside
      aria-label={t("title")}
      className="flex flex-col gap-4 max-sm:hidden xl:sticky xl:top-6 xl:w-[19rem] xl:shrink-0"
    >
      {summary.kind === "unavailable" ? null : (
        <DeliveryAttentionBlock
          activeReason={activeAttentionReason}
          attention={summary.kind === "ready" ? summary.attention : []}
          isLoading={summary.kind === "loading"}
          onSelect={onAttentionSelect}
        />
      )}
      <DeliveryImpactBlock impact={impact} />
      {summary.kind === "unavailable" ? null : (
        <DeliveryNextShipmentCard
          isLoading={summary.kind === "loading"}
          model={summary.kind === "ready" ? summary.nextShipment : null}
          onReveal={onRevealNextShipment}
          resetsFilters={revealResetsFilters}
        />
      )}
    </aside>
  );
}
