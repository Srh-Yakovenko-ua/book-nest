"use client";

import type { Nullable, RelationshipRuleSeverity } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import type { UiIconName } from "@/components/icons";

import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { RelationshipRuleVerdict } from "../model/relationship-rule-findings";
import type { RelationshipRuleConfirmation } from "../model/use-relationship-rule-findings";
import type {
  RelationshipRuleNoticeContent,
  RelationshipRuleRelated,
} from "../model/use-relationship-rule-notice-content";

import {
  isRelationshipRuleAlert,
  toRelationshipRuleNoticeGroups,
} from "../model/relationship-rule-findings";
import { useRelationshipRuleNoticeContent } from "../model/use-relationship-rule-notice-content";

const RULE_NOTICE_TONES = {
  block: {
    box: "border-error bg-error-soft text-error",
    icon: "alert-circle",
    reasons: "text-foreground",
  },
  info: {
    box: "border-border bg-muted/40 text-muted-foreground",
    icon: "info",
    reasons: "text-muted-foreground",
  },
  warning: {
    box: "border-warning/40 bg-warning-soft/60 text-warning",
    icon: "alert-triangle",
    reasons: "text-foreground",
  },
} as const satisfies Record<
  RelationshipRuleSeverity,
  { box: string; icon: UiIconName; reasons: string }
>;

type RelationshipRuleNoticeProps = {
  blockTitle: string;
  candidate: string;
  checkboxRef: Ref<HTMLButtonElement>;
  confirmation: Nullable<RelationshipRuleConfirmation>;
  headingRef: Ref<HTMLHeadingElement>;
  reasonId: string;
  related: RelationshipRuleRelated;
  verdict: RelationshipRuleVerdict;
};

type RuleAlertAnnouncement = "alert" | "status-summary";

type RuleAlertHeading = {
  ref: Ref<HTMLHeadingElement>;
};

export function RelationshipRuleNotice({
  blockTitle,
  candidate,
  checkboxRef,
  confirmation,
  headingRef,
  reasonId,
  related,
  verdict,
}: RelationshipRuleNoticeProps) {
  const t = useTranslations("relationships.editor.rules");
  const toContent = useRelationshipRuleNoticeContent({ candidate, related });

  return (
    <>
      {toRelationshipRuleNoticeGroups(verdict).map((group, index) => (
        <RuleAlert
          announcement={
            isRelationshipRuleAlert({ origin: verdict.origin, severity: group.severity })
              ? "alert"
              : "status-summary"
          }
          checkboxRef={checkboxRef}
          confirmation={group.severity === "warning" ? confirmation : null}
          content={toContent(group)}
          heading={index === 0 ? { ref: headingRef } : null}
          key={group.severity}
          reasonId={group.severity === "block" ? reasonId : null}
          severity={group.severity}
          title={group.severity === "block" ? blockTitle : t(`${group.severity}.title`)}
        />
      ))}
    </>
  );
}

function RuleAlert({
  announcement,
  checkboxRef,
  confirmation,
  content,
  heading,
  reasonId,
  severity,
  title,
}: {
  announcement: RuleAlertAnnouncement;
  checkboxRef: Ref<HTMLButtonElement>;
  confirmation: Nullable<RelationshipRuleConfirmation>;
  content: RelationshipRuleNoticeContent;
  heading: Nullable<RuleAlertHeading>;
  reasonId: Nullable<string>;
  severity: RelationshipRuleSeverity;
  title: string;
}) {
  const titleId = useId();
  const ownReasonId = useId();
  const tone = RULE_NOTICE_TONES[severity];
  const reasonsId = reasonId ?? ownReasonId;

  return (
    <Alert
      aria-labelledby={titleId}
      className={cn("rounded-xl px-3 py-2.5", tone.box)}
      role="region"
    >
      <UiIcon name={tone.icon} size={16} />
      <div
        className="col-start-2 flex min-w-0 flex-col gap-1"
        key={announcement}
        role={announcement === "alert" ? "alert" : undefined}
      >
        <AlertTitle>
          <h3
            className={cn(
              "font-sans text-base font-semibold wrap-break-word text-foreground",
              heading !== null && RETRY_FOCUS_RING.onTarget,
            )}
            id={titleId}
            ref={heading?.ref}
            tabIndex={heading === null ? undefined : -1}
          >
            {title}
          </h3>
        </AlertTitle>
        <AlertDescription className={cn("min-w-0 wrap-break-word", tone.reasons)} id={reasonsId}>
          {content.kind === "conflict" ? (
            <RuleConflict {...content} />
          ) : (
            <RuleTextList texts={content.reasons} />
          )}
        </AlertDescription>
      </div>
      {confirmation === null ? null : (
        <RuleConfirmation
          checkboxRef={checkboxRef}
          confirmation={confirmation}
          reasonsId={reasonsId}
        />
      )}
    </Alert>
  );
}

function RuleConfirmation({
  checkboxRef,
  confirmation: { checkboxId, isConfirmed, labelId, onConfirmedChange },
  reasonsId,
}: {
  checkboxRef: Ref<HTMLButtonElement>;
  confirmation: RelationshipRuleConfirmation;
  reasonsId: string;
}) {
  const t = useTranslations("relationships.editor.rules");

  return (
    <div className="group/confirm col-start-2 mt-1.5 flex min-w-0 items-center gap-2.5">
      <Checkbox
        aria-describedby={reasonsId}
        checked={isConfirmed}
        className="border-muted-foreground bg-background group-hover/confirm:border-foreground dark:bg-background"
        id={checkboxId}
        onCheckedChange={(checked) => onConfirmedChange(checked === true)}
        ref={checkboxRef}
      />
      <Label
        className="min-w-0 flex-1 cursor-pointer py-1 leading-snug font-normal text-foreground max-sm:min-h-11"
        htmlFor={checkboxId}
        id={labelId}
      >
        {t("confirm")}
      </Label>
    </div>
  );
}

function RuleConflict({
  candidate,
  existing,
  notes,
}: Extract<RelationshipRuleNoticeContent, { kind: "conflict" }>) {
  const t = useTranslations("relationships.editor.rules.warning");

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span>{t("lead", { count: existing.length })}</span>
      <dl className="flex min-w-0 flex-col gap-1">
        <div
          className={cn(
            "flex min-w-0 gap-x-1.5 gap-y-0.5",
            existing.length === 1 ? "flex-wrap" : "flex-col",
          )}
        >
          <dt className="text-muted-foreground">{t("existing", { count: existing.length })}</dt>
          <dd className="min-w-0">
            {existing.length === 1 ? (
              existing.map((title) => <RuleConflictTitle key={title} title={title} />)
            ) : (
              <ul className="flex min-w-0 list-disc flex-col gap-0.5 ps-5 marker:text-muted-foreground">
                {existing.map((title) => (
                  <li key={title}>
                    <RuleConflictTitle title={title} />
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div className="flex min-w-0 flex-wrap gap-x-1.5 gap-y-0.5">
          <dt className="text-muted-foreground">{t("candidate")}</dt>
          <dd className="min-w-0">
            <RuleConflictTitle title={candidate} />
          </dd>
        </div>
      </dl>
      {notes.length === 0 ? null : <RuleTextList texts={notes} />}
    </div>
  );
}

function RuleConflictTitle({ title }: { title: string }) {
  return <strong className="font-semibold wrap-break-word text-ink">{title}</strong>;
}

function RuleTextList({ texts }: { texts: readonly string[] }) {
  return (
    <ul className="flex min-w-0 flex-col gap-1">
      {texts.map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  );
}
