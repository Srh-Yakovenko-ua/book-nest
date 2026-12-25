"use client";

import type { ReactNode } from "react";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Illustration } from "@/components/illustration";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";

import type {
  GraphPathEndpointKey,
  GraphPathStatus,
} from "../../model/workspace/graph-path-status";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";

import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";
import { GRAPH_PATH_IDS } from "./graph-path-ids";

const PATH_STATUS_STYLES = {
  action: "h-11 sm:h-8",
  card: "flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-5 text-center sm:p-6",
  illustration: "h-auto w-full max-w-md",
  text: "text-sm text-muted-foreground",
  title: "font-heading text-lg font-medium text-ink",
} as const;

type GraphPathStatusMessageProps = StatusContentProps & {
  params: Pick<GraphWorkspaceParams, GraphPathEndpointKey>;
};

type StatusContentProps = {
  bookId: string;
  onClear: () => void;
  onRetry: () => void;
  status: GraphPathStatus;
};

export function GraphPathStatusMessage({
  bookId,
  onClear,
  onRetry,
  params,
  status,
}: GraphPathStatusMessageProps) {
  return (
    <div aria-live="polite">
      <StatusContent
        bookId={bookId}
        key={[params.from, params.to, status.kind].join(":")}
        onClear={onClear}
        onRetry={onRetry}
        status={status}
      />
    </div>
  );
}

function FailureCard({
  onRetry,
  reason,
}: {
  onRetry: () => void;
  reason: "endpointError" | "error";
}) {
  const t = useTranslations("relationships.workspace.path");

  return (
    <StatusCard>
      <h2 className={PATH_STATUS_STYLES.title}>{t(`${reason}.title`)}</h2>
      <StatusText>{t(`${reason}.description`)}</StatusText>
      <Button
        className={PATH_STATUS_STYLES.action}
        onClick={onRetry}
        size="card"
        type="button"
        variant="outline"
      >
        <UiIcon name="refresh" size={16} />
        {t("error.retry")}
      </Button>
    </StatusCard>
  );
}

function FoundHeading({ steps }: { steps: number }) {
  const t = useTranslations("relationships.workspace.path.found");
  const isDirect = steps === 1;

  return (
    <div className="flex flex-col gap-0.5">
      <h2 className="flex items-center gap-2 font-heading text-lg font-medium text-ink">
        <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
        {isDirect ? t("direct") : t("title")}
      </h2>
      {isDirect ? null : <p className={PATH_STATUS_STYLES.text}>{t("count", { count: steps })}</p>}
    </div>
  );
}

function StatusCard({ children }: { children: ReactNode }) {
  return <div className={PATH_STATUS_STYLES.card}>{children}</div>;
}

function StatusContent({ bookId, onClear, onRetry, status }: StatusContentProps) {
  const t = useTranslations("relationships.workspace.path");

  switch (status.kind) {
    case "endpointError":
    case "error":
      return <FailureCard onRetry={onRetry} reason={status.kind} />;
    case "found":
      return <FoundHeading steps={status.path.edges.length} />;
    case "limited":
    case "same":
    case "unknown":
      return (
        <StatusCard>
          <StatusText>{t(status.kind)}</StatusText>
        </StatusCard>
      );
    case "loading":
      return (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Spinner />
          <StatusText>{t("loading")}</StatusText>
        </div>
      );
    case "notFound":
      return (
        <StatusCard>
          <Illustration
            className={PATH_STATUS_STYLES.illustration}
            name="character-relationships/path-not-found"
            size="xs"
          />
          <h2 className={PATH_STATUS_STYLES.title}>{t("notFound.title")}</h2>
          <StatusText>{t("notFound.description")}</StatusText>
        </StatusCard>
      );
    case "partial":
    case "ready":
      return null;
    case "start":
      return (
        <StatusCard>
          <Illustration
            className={PATH_STATUS_STYLES.illustration}
            name="character-relationships/path-start"
            size="xs"
          />
          <h2 className={PATH_STATUS_STYLES.title}>{t("start.title")}</h2>
          <StatusText>{t("start.description")}</StatusText>
        </StatusCard>
      );
    case "tooFew":
      return (
        <StatusCard>
          <h2 className={PATH_STATUS_STYLES.title}>{t("tooFew.title")}</h2>
          <Button asChild className={PATH_STATUS_STYLES.action} size="card" variant="outline">
            <Link href={getBookCharactersListPath(bookId)}>{t("tooFew.link")}</Link>
          </Button>
        </StatusCard>
      );
    case "unavailable":
      return (
        <StatusCard>
          <StatusText>{t("unavailable")}</StatusText>
          <Button
            className={PATH_STATUS_STYLES.action}
            onClick={onClear}
            size="card"
            type="button"
            variant="outline"
          >
            {t("clear")}
          </Button>
        </StatusCard>
      );
    default:
      return assertNever(status);
  }
}

function StatusText({ children }: { children: ReactNode }) {
  return (
    <p className={PATH_STATUS_STYLES.text} id={GRAPH_PATH_IDS.status}>
      {children}
    </p>
  );
}
