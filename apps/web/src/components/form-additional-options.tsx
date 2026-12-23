"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormSectionCard } from "@/components/ui/form-section-card";

type FormAdditionalOptionsProps = {
  children: ReactNode;
  isInitiallyOpen: boolean;
  needsAttention: boolean;
};

export function FormAdditionalOptions({
  children,
  isInitiallyOpen,
  needsAttention,
}: FormAdditionalOptionsProps) {
  const t = useTranslations("common.form");
  const [isOpen, setOpen] = useState(isInitiallyOpen || needsAttention);

  if (needsAttention && !isOpen) setOpen(true);

  return (
    <FormSectionCard
      collapse={{ onOpenChange: setOpen, open: isOpen }}
      headingLevel={3}
      icon="sliders"
      title={t("additional")}
    >
      {children}
    </FormSectionCard>
  );
}
