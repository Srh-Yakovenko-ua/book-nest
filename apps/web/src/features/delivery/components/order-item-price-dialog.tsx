"use client";

import type { Nullable } from "@app/shared";

import { DELIVERY_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { useReadFreshBook } from "@/features/books/api/use-book";
import { useUpdateDelivery } from "@/features/books/api/use-delivery";
import { useDeliveryErrorText } from "@/features/books/hooks/use-delivery-error-text";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { applyMappedFieldErrors } from "@/lib/api-errors";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { formatNumber } from "@/lib/format";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { DeliveryOrderBookModel } from "../model/order-card-model";

import { useDeliverySubmission } from "../hooks/use-delivery-submission";
import { optionalNumber } from "../model/create-book-order-draft";
import { DeliveryFormNotices } from "./delivery-form-notices";
import { Field, invalidProps } from "./order-dialog-parts";

const PRICE_INPUT_ID = "order-item-price";

type OrderItemPriceDialogProps = {
  book: DeliveryOrderBookModel;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type PriceFormValues = { price: string };

export function OrderItemPriceDialog({ book, onOpenChange, open }: OrderItemPriceDialogProps) {
  const t = useTranslations("delivery.priceDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description", { title: book.title })}
      size="compact"
      title={t("title")}
    >
      <PriceForm {...dialog.form} book={book} />
    </FormDialogFrame>
  );
}

function PriceForm({
  book: { bookId, currency, id: deliveryId, price, resetsOrderTotal },
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { book: DeliveryOrderBookModel }) {
  const locale = useLocale();
  const t = useTranslations("delivery.priceDialog");
  const tErrors = useTranslations("books.details.delivery.errors");
  const tForm = useTranslations("common.form");
  const deliveryErrorText = useDeliveryErrorText();
  const formRef = useRef<HTMLFormElement>(null);
  const [baseline, setBaseline] = useState(price);
  const updateDelivery = useUpdateDelivery();
  const readFreshBook = useReadFreshBook();
  const submission = useDeliverySubmission({ onDone });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setError,
  } = useForm<PriceFormValues>({
    defaultValues: { price: price === null ? "" : String(price) },
    resolver: zodResolver(
      z.object({
        price: z
          .string()
          .refine((value) => (optionalNumber(value) ?? Infinity) > DELIVERY_INPUT_LIMITS.priceMin, {
            message: tErrors("price"),
          })
          .refine((value) => (optionalNumber(value) ?? 0) <= DELIVERY_INPUT_LIMITS.priceMax, {
            message: tErrors("priceMax", {
              max: formatNumber(DELIVERY_INPUT_LIMITS.priceMax, locale),
            }),
          }),
      }),
    ),
    shouldFocusError: false,
  });
  const isDirty = optionalNumber(useWatch({ control, name: "price" })) !== baseline;
  const isSubmitDisabled = !isDirty || submission.isRepeatUnsafe;
  const priceField = { error: errors.price?.message, id: PRICE_INPUT_ID };

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: submission.isBusy,
    isUnresolved: submission.isUnresolved,
  });
  useInvalidFieldFocus({
    attempt: submitCount,
    containerRef: formRef,
    isBusy: submission.isBusy,
  });

  function explainRejection(error: unknown): Nullable<string> {
    const { isFullyHandled } = applyMappedFieldErrors<PriceFormValues>({
      error,
      form: { setError },
      targetOf: ({ field }) =>
        field === "price" ? { message: tForm("errors.invalidValue"), path: field } : null,
    });
    return isFullyHandled ? null : deliveryErrorText(error);
  }

  function save(values: PriceFormValues) {
    const payload = { price: optionalNumber(values.price) };
    submission.save({
      announce: ({ isMounted, result }) => {
        if (isMounted) return;
        linkSavedToast({ toastId: toast.success(tForm("changesSaved")), write: result });
      },
      explain: explainRejection,
      onLaterInput: () => setBaseline(payload.price),
      readInput: () => getValues(),
      verify: async () => {
        const { active } = (await readFreshBook(bookId)).delivery;
        return active?.id === deliveryId && active.price === payload.price;
      },
      write: () => updateDelivery.mutateAsync({ deliveryId, id: bookId, payload }),
    });
  }

  return (
    <FormDialogForm
      isBusy={submission.isBusy}
      onSubmit={(event) => {
        if (!isSubmitDisabled) void handleSubmit(save)(event);
      }}
      ref={formRef}
    >
      <FormDialogBody>
        <Field {...priceField} label={t("price")}>
          <div className="flex items-center gap-2">
            <Input
              {...invalidProps(priceField)}
              className="h-10"
              id={PRICE_INPUT_ID}
              inputMode="decimal"
              min={DELIVERY_INPUT_LIMITS.priceMin}
              onKeyDown={blockNegativeNumberKeys}
              onPaste={blockNegativeNumberPaste}
              step="0.01"
              type="number"
              {...register("price")}
            />
            {currency === null ? null : (
              <span className="text-sm text-muted-foreground">{currency}</span>
            )}
          </div>
        </Field>
        <p className="text-xs text-muted-foreground">{t("hint")}</p>
        {resetsOrderTotal ? (
          <p className="flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning-soft p-2.5 text-xs text-warning">
            <UiIcon className="mt-px" name="alert-triangle" size={14} />
            {t("totalResetWarning")}
          </p>
        ) : null}
        <DeliveryFormNotices submission={submission} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : tForm("noChanges")}
        isBusy={submission.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={tForm("save")}
      />
    </FormDialogForm>
  );
}
