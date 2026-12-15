"use client";

import type { LoanDirection, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { LoanHistoryControllerPeopleParams } from "@/shared/api/generated/model";

import { FilterSection } from "@/components/filters/filter-section";

import type { LoanContactSelection } from "../../model/loan-contact-selection";

import { LoanHistoryPersonPicker } from "../history/loan-history-person-picker";
import { LoanContactPicker } from "../loan-contact-picker";

type KnownContact = {
  contactId: string;
  name: Nullable<string>;
};

type LoanContactFilterFieldProps = {
  appliedContact: KnownContact;
  direction: LoanDirection;
  id: string;
  label: string;
  onChange: (contactId: string) => void;
  placeholder: string;
  value: string;
};

type LoanHistoryPersonFilterFieldProps = {
  enabled: boolean;
  id: string;
  label: string;
  onChange: (contactId: string) => void;
  scope: LoanHistoryControllerPeopleParams;
  value: string;
};

export function LoanContactFilterField({
  appliedContact,
  direction,
  id,
  label,
  onChange,
  placeholder,
  value,
}: LoanContactFilterFieldProps) {
  const tCommon = useTranslations("common");
  const [picked, setPicked] = useState<Nullable<KnownContact>>(null);
  const known = [picked, appliedContact].find((contact) => contact?.contactId === value);
  const knownName = known?.name ?? null;
  const isNameLoading = value !== "" && knownName === null;
  const selection: Nullable<LoanContactSelection> =
    value === "" ? null : { contactId: value, kind: "picked", name: knownName ?? "" };

  function changeSelection(next: Nullable<LoanContactSelection>) {
    const nextPicked =
      next?.kind === "picked" ? { contactId: next.contactId, name: next.name } : null;
    setPicked(nextPicked);
    onChange(nextPicked?.contactId ?? "");
  }

  return (
    <FilterSection title={label}>
      <LoanContactPicker
        direction={direction}
        id={id}
        invalid={false}
        label={label}
        onChange={changeSelection}
        opensOnFocus={false}
        placeholder={isNameLoading ? tCommon("loading") : placeholder}
        value={selection}
      />
    </FilterSection>
  );
}

export function LoanHistoryPersonFilterField({
  enabled,
  id,
  label,
  onChange,
  scope,
  value,
}: LoanHistoryPersonFilterFieldProps) {
  return (
    <FilterSection title={label}>
      <LoanHistoryPersonPicker
        contactId={value}
        enabled={enabled}
        id={id}
        onChange={onChange}
        scope={scope}
      />
    </FilterSection>
  );
}
