"use client";

import type { ComponentProps } from "react";

import { useTranslations } from "next-intl";

import { Label } from "@/components/ui/label";

type FormFieldLabelProps = ComponentProps<typeof Label> & {
  requirement?: "optional" | "required";
};

export function FormFieldLabel({ requirement, ...props }: FormFieldLabelProps) {
  const t = useTranslations("common.form");

  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
      <Label {...props} />
      {requirement === "required" ? (
        <span aria-hidden className="text-sm leading-none text-destructive">
          *
        </span>
      ) : null}
      {requirement === "optional" ? (
        <span className="text-xs leading-none text-muted-foreground">{t("optional")}</span>
      ) : null}
    </div>
  );
}
