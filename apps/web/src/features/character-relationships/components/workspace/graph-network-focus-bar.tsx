"use client";

import type { Nullable } from "@app/shared";

import { ArrowLeft, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";

import { useNetworkBucketLabel } from "./use-network-bucket-label";

const FOCUS_BAR = {
  hitArea: "relative after:absolute after:inset-x-0 after:-inset-y-2",
  title: {
    group: "font-semibold text-foreground",
    neutral: "font-medium text-muted-foreground",
  },
} as const;

export type GraphNetworkFocusHeading =
  | { kind: "filtered"; label: NetworkBucketLabel }
  | { kind: "group"; label: NetworkBucketLabel; linkedGroups: number; members: number }
  | { kind: "unconfirmed" };

type GraphNetworkFocusBarProps = {
  heading: GraphNetworkFocusHeading;
  onBack: () => void;
  onOpenMembers: Nullable<() => void>;
};

export function GraphNetworkFocusBar({
  heading,
  onBack,
  onOpenMembers,
}: GraphNetworkFocusBarProps) {
  const t = useTranslations("relationships.workspace.network.focus");
  const toLabel = useNetworkBucketLabel();
  const title = heading.kind === "unconfirmed" ? t("pending") : toLabel(heading.label);
  const isGroup = heading.kind !== "unconfirmed" && heading.label.kind === "group";
  const hasDetails = heading.kind === "group" || onOpenMembers !== null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <Breadcrumb aria-label={t("breadcrumb")} className="min-w-0">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <button
                className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-sm px-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={onBack}
                type="button"
              >
                <ArrowLeft aria-hidden className="size-4" />
                {t("overview")}
              </button>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem className="min-w-0">
            <h2 className="flex min-w-0 text-sm">
              <BreadcrumbPage
                className={cn(
                  "flex min-w-0",
                  isGroup ? FOCUS_BAR.title.group : FOCUS_BAR.title.neutral,
                )}
              >
                <TruncatedText text={title} />
              </BreadcrumbPage>
            </h2>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {hasDetails ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {heading.kind === "group" ? (
            <p className="text-sm text-muted-foreground">
              {t("summary", { linkedGroups: heading.linkedGroups, members: heading.members })}
            </p>
          ) : null}
          {onOpenMembers === null ? null : (
            <Button
              className={FOCUS_BAR.hitArea}
              onClick={onOpenMembers}
              size="sm"
              type="button"
              variant="outline"
            >
              <UsersRound aria-hidden />
              {t("openMembers")}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
