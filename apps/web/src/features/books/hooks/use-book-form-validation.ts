"use client";

import type { Resolver } from "react-hook-form";

import { useTranslations } from "next-intl";

import type { FieldMessageOverrides } from "@/lib/localized-issue";

import { useLocalizedResolver } from "@/hooks/use-localized-resolver";

import type { BookErrorField } from "../model/book-form-error-fields";
import type { BookFormMode } from "../model/book-form-mode";
import type { CreateBookFormOutput, CreateBookFormValues } from "../model/create-book-form";

import { pruneStatusPayload } from "../model/book-status-fields";
import {
  createBookFormDefaults,
  CreateBookFormSchema,
  UpdateBookFormSchema,
} from "../model/create-book-form";

type BookFormResolver = Resolver<CreateBookFormValues, unknown, CreateBookFormOutput>;

export function useBookFormValidation(mode: BookFormMode) {
  const t = useTranslations("books");
  const tDetails = useTranslations("books.details");
  const tContactPicker = useTranslations("loans.contactPicker");
  const tForm = useTranslations("common.form");

  const exceedsTotalMessage = t("bookType.errors.exceedsTotal");
  const futureProgressDate = { invalid: tDetails("reading.errors.dateFuture") };
  const messages: FieldMessageOverrides = {
    authors: { required: t("fields.authorsRequired") },
    "deliveryInfo.currency": { required: tForm("required.currency") },
    "deliveryInfo.expectedDeliveryDate": {
      invalid: tDetails("delivery.errors.expectedBeforeOrder"),
    },
    "deliveryInfo.orderDate": { invalid: tDetails("delivery.errors.orderDateFuture") },
    "deliveryInfo.trackingUrl": { invalid: tDetails("delivery.errors.trackingUrl") },
    "loanInfo.expectedReturnDate": { invalid: tDetails("loan.errors.returnBeforeLoan") },
    "loanInfo.loanDate": { invalid: tDetails("loan.errors.loanDateFuture") },
    "loanInfo.personName": { required: tContactPicker("required") },
    newSeries: { invalid: t("bookType.errors.seriesRequired") },
    partNumber: { invalid: exceedsTotalMessage, required: tForm("errors.required") },
    queuePriorityReasonCustomText: { required: t("organization.priority.customReason.error") },
    "readingProgress.abandonedAt": futureProgressDate,
    "readingProgress.finishedAt": futureProgressDate,
    "readingProgress.pausedAt": futureProgressDate,
    "readingProgress.startedAt": futureProgressDate,
    title: { required: tForm("required.name") },
  } satisfies { [Field in BookErrorField]?: FieldMessageOverrides[string] };

  const createResolver = useLocalizedResolver(CreateBookFormSchema, messages);
  const editResolver = useLocalizedResolver(UpdateBookFormSchema, messages);
  const validate = (mode === "edit" ? editResolver : createResolver) as BookFormResolver;

  const resolver: BookFormResolver = (values, context, options) =>
    validate(
      pruneStatusPayload({
        ...values,
        ownershipStatus: values.ownershipStatus ?? createBookFormDefaults.ownershipStatus,
        readingStatus: values.readingStatus ?? createBookFormDefaults.readingStatus,
      }),
      context,
      options,
    );

  function rejectedMessageOf(field: BookErrorField): string {
    const message = field === "partNumber" ? undefined : messages[field]?.invalid;
    return message ?? tForm("errors.invalidValue");
  }

  return { exceedsTotalMessage, rejectedMessageOf, resolver };
}
