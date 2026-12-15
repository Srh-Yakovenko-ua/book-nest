"use client";

import type { DeliveryFacetEntry } from "@app/shared";

import { useTranslations } from "next-intl";

import type { FacetOptionsStatus } from "@/components/facet-multiselect";

import { FacetMultiselect } from "@/components/facet-multiselect";
import { FilterSection } from "@/components/filters/filter-section";
import { withSelectedFacetOptions } from "@/lib/filters/facet-options";

type DeliveryFacetFieldProps = {
  description?: string;
  entries: readonly DeliveryFacetEntry[] | undefined;
  onChange: (next: string[]) => void;
  onRetry: () => void;
  status: FacetOptionsStatus;
  value: string[];
};

type DeliveryFacetKind = keyof typeof DELIVERY_FACET_UNAVAILABLE;

const DELIVERY_FACET_UNAVAILABLE = {
  service: "value",
  store: "store",
} as const;

export function ServiceFilterField(props: DeliveryFacetFieldProps) {
  return <DeliveryFacetField kind="service" {...props} />;
}

export function StoreFilterField(props: DeliveryFacetFieldProps) {
  return <DeliveryFacetField kind="store" {...props} />;
}

function DeliveryFacetField({
  description,
  entries,
  kind,
  onChange,
  onRetry,
  status,
  value,
}: DeliveryFacetFieldProps & { kind: DeliveryFacetKind }) {
  const t = useTranslations("delivery.advancedFilters");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const label = t(`sections.${kind}`);
  const fallbackLabel = (name: string) =>
    name.trim() === "" ? tUnavailable(DELIVERY_FACET_UNAVAILABLE[kind]) : name;
  const options = withSelectedFacetOptions({
    countsKnown: status === "success" && entries !== undefined,
    fallbackLabel,
    options: (entries ?? []).map((entry) => ({
      count: entry.count,
      label: entry.name,
      value: entry.name,
    })),
    optionsComplete: true,
    selected: value,
  });

  return (
    <FilterSection description={description} title={label}>
      <FacetMultiselect
        emptyText={t(`${kind}.empty`)}
        fallbackLabel={fallbackLabel}
        label={label}
        onRetry={onRetry}
        onValueChange={onChange}
        options={options}
        placeholder={t(`${kind}.placeholder`)}
        searchPlaceholder={t(`${kind}.search`)}
        selectedText={(count) => t(`${kind}.selected`, { count })}
        status={status}
        value={value}
      />
    </FilterSection>
  );
}
