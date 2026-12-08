"use client";

import type { Nullable } from "@app/shared";

import { useEffect, useId, useRef, useState } from "react";

import type {
  RelationshipRuleFindingView,
  RelationshipRuleVerdict,
} from "./relationship-rule-findings";

import { toRelationshipRuleConfirmationKey } from "./relationship-rule-findings";

export type RelationshipRuleConfirmation = {
  checkboxId: string;
  isConfirmed: boolean;
  labelId: string;
  onConfirmedChange: (confirmed: boolean) => void;
};

export function useRelationshipRuleFindings(identity: string) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const checkboxRef = useRef<HTMLButtonElement>(null);
  const checkboxId = useId();
  const labelId = useId();
  const isFocusPending = useRef(false);
  const [server, setServer] = useState<Nullable<readonly RelationshipRuleFindingView[]>>(null);
  const [observedIdentity, setObservedIdentity] = useState(identity);
  const [confirmedKey, setConfirmedKey] = useState<Nullable<string>>(null);

  if (observedIdentity !== identity) {
    setObservedIdentity(identity);
    setServer(null);
    setConfirmedKey(null);
  }

  useEffect(() => {
    if (!isFocusPending.current) return;
    isFocusPending.current = false;
    headingRef.current?.focus();
  });

  function report(findings: readonly RelationshipRuleFindingView[]) {
    isFocusPending.current = true;
    setServer(findings);
  }

  function toConfirmation(
    verdict: Nullable<RelationshipRuleVerdict>,
  ): Nullable<RelationshipRuleConfirmation> {
    const confirmationKey = toRelationshipRuleConfirmationKey({ identity, verdict });
    if (confirmationKey === null) return null;
    return {
      checkboxId,
      isConfirmed: confirmedKey === confirmationKey,
      labelId,
      onConfirmedChange: (confirmed) => setConfirmedKey(confirmed ? confirmationKey : null),
    };
  }

  return {
    checkboxRef,
    clear: () => setServer(null),
    focus: () => headingRef.current?.focus(),
    focusConfirmation: () => checkboxRef.current?.focus(),
    headingRef,
    report,
    server,
    toConfirmation,
  };
}
