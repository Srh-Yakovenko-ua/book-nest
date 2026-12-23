"use client";

import type { Currency } from "@app/shared";
import type { ReactNode } from "react";

import { CurrencySchema, DELIVERY_INPUT_LIMITS } from "@app/shared";

import { DateField } from "@/components/date-field";
import { FormFieldLabel } from "@/components/form-field-label";
import { UiIcon, type UiIconName } from "@/components/icons";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { STORE_SOURCE_CURRENCIES } from "@/features/books/model/store-source";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { cn } from "@/lib/utils";

const MONEY_INPUT = {
  hiddenSteppers:
    "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
  step: "1",
} as const;

type FieldProps = {
  className?: string;
  error?: string;
  id: string;
  label: string;
  required?: boolean;
};

type TextualFieldProps = FieldProps & {
  onChange: (value: string) => void;
  value: string;
};

export function CurrencyField({
  onChange,
  placeholder,
  value,
  ...field
}: FieldProps & {
  onChange: (value: Currency) => void;
  placeholder: string;
  value: "" | Currency;
}) {
  return (
    <Field {...field}>
      <Select
        onValueChange={(next) => {
          const currency = CurrencySchema.safeParse(next);
          if (currency.success) onChange(currency.data);
        }}
        value={value}
      >
        <SelectTrigger
          {...invalidProps(field)}
          className="h-10 w-full data-[size=default]:h-10"
          id={field.id}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {STORE_SOURCE_CURRENCIES.map((currency) => (
            <SelectItem key={currency} value={currency}>
              {currency}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function Field({
  children,
  className,
  error,
  id,
  label,
  required,
}: FieldProps & { children: ReactNode }) {
  const requirement = required ? "required" : "optional";

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <FormFieldLabel htmlFor={id} requirement={required === undefined ? undefined : requirement}>
        {label}
      </FormFieldLabel>
      {children}
      <FieldError error={{ message: error }} id={fieldErrorId(id)} />
    </div>
  );
}

export function fieldErrorId(id: string): string {
  return `${id}-error`;
}

export function FormSection({
  children,
  description,
  icon,
  title,
}: {
  children: ReactNode;
  description: string;
  icon: UiIconName;
  title: string;
}) {
  return (
    <section className="flex flex-col gap-5 border-b border-border pb-6 last:border-b-0 last:pb-0">
      <header className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
          <UiIcon name={icon} size={18} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-heading text-base leading-tight font-semibold text-ink">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

export function FreeOrderField({
  checked,
  hint,
  label,
  onChange,
}: {
  checked: boolean;
  hint: string;
  label: string;
  onChange: (isFree: boolean) => void;
}) {
  return (
    <Label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 font-normal">
      <Checkbox
        checked={checked}
        className="mt-0.5"
        onCheckedChange={(next) => onChange(next === true)}
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium text-ink">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
    </Label>
  );
}

export function invalidProps({ error, id }: Pick<FieldProps, "error" | "id">) {
  const isInvalid = error !== undefined;
  return {
    "aria-describedby": isInvalid ? fieldErrorId(id) : undefined,
    "aria-invalid": isInvalid,
  };
}

export function LabeledDateField({
  allowFuture,
  disablePast,
  onChange,
  value,
  ...field
}: TextualFieldProps & { allowFuture?: boolean; disablePast?: boolean }) {
  const { "aria-describedby": describedBy, "aria-invalid": invalid } = invalidProps(field);
  return (
    <Field required={false} {...field}>
      <DateField
        allowFuture={allowFuture}
        ariaLabel={field.label}
        className="h-10 max-sm:h-11"
        describedBy={describedBy}
        disablePast={disablePast}
        id={field.id}
        invalid={invalid}
        onChange={(next) => onChange(next ?? "")}
        value={value}
      />
    </Field>
  );
}

export function MoneyField({
  hideSteppers = false,
  onChange,
  value,
  ...field
}: TextualFieldProps & { hideSteppers?: boolean }) {
  return (
    <Field required={false} {...field}>
      <Input
        {...inputProps(field)}
        className={cn("h-10", hideSteppers && MONEY_INPUT.hiddenSteppers)}
        id={field.id}
        inputMode="decimal"
        min="0"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={blockNegativeNumberKeys}
        onPaste={blockNegativeNumberPaste}
        step={MONEY_INPUT.step}
        type="number"
        value={value}
      />
    </Field>
  );
}

export function NoteField({ onChange, value, ...field }: TextualFieldProps) {
  return (
    <Field required={false} {...field}>
      <Textarea
        {...invalidProps(field)}
        id={field.id}
        maxLength={DELIVERY_INPUT_LIMITS.noteMax}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
    </Field>
  );
}

export function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-ink tabular-nums">{value}</span>
    </div>
  );
}

export function TextField({
  onChange,
  type = "text",
  value,
  ...field
}: TextualFieldProps & { type?: "text" | "url" }) {
  return (
    <Field required={false} {...field}>
      <Input
        {...inputProps(field)}
        autoComplete="off"
        className="h-10"
        id={field.id}
        onChange={(event) => onChange(event.target.value)}
        type={type}
        value={value}
      />
    </Field>
  );
}

function inputProps({ required, ...field }: Pick<FieldProps, "error" | "id" | "required">) {
  return { ...invalidProps(field), "aria-required": required };
}
