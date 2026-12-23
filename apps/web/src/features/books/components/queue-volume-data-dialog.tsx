"use client";

import type {
  BookView,
  BulkPagesCountFailureReason,
  BulkPagesCountResult,
  Nullable,
  ReadingQueueItemView,
} from "@app/shared";
import type { Control, UseFormRegister, UseFormSetValue } from "react-hook-form";

import { QUEUE_VOLUME_BULK_MAX } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Controller, useFieldArray, useForm, useFormState, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { BooksControllerListFormatItem } from "@/shared/api/generated/model";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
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
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { cn } from "@/lib/utils";

import type { QueueVolumeGapReason } from "../model/queue-volume";
import type { VolumeFormValues, VolumeRowMeta, VolumeRowValue } from "../model/queue-volume-form";

import { useReadFreshBook } from "../api/use-book";
import { useBulkUpdatePagesCount } from "../api/use-queue-volume";
import { useReadFreshReadingQueue } from "../api/use-reading-queue";
import { LIBRARY_FORMAT_VALUES } from "../model/library-query";
import {
  buildVolumeSchema,
  canMarkUnavailable,
  isVolumeRowFilled,
  isVolumeRowSaved,
  isVolumeRowUntouched,
  PAGES_COUNT_RANGE,
  refreshVolumeMeta,
  toPagesCountItems,
  volumeSeed,
} from "../model/queue-volume-form";
import {
  EMPTY_QUEUE_FILTERS,
  matchesQueueFilters,
  matchesQueueSearch,
} from "../model/reading-queue-filters";
import { isRepeatUnsafe } from "../model/submission-repeat";

const FILTERS_ROW_THRESHOLD = 10;

const REASON_KEYS = {
  invalid_progress: "reason.invalidProgress",
  missing_page_count: "reason.missingPageCount",
} as const satisfies Record<QueueVolumeGapReason, string>;

type QueueVolumeDataDialogProps = {
  items: ReadingQueueItemView[];
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type RowFailure = Exclude<BulkPagesCountFailureReason, "not_found">;

type VolumeWrite = {
  freshBooks: ReadonlyMap<string, BookView>;
  result: BulkPagesCountResult;
};

export function QueueVolumeDataDialog({ items, onOpenChange, open }: QueueVolumeDataDialogProps) {
  const t = useTranslations("readingQueue.volumeModal");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame {...frame} description={t("description")} size="wide" title={t("title")}>
      <VolumeDataForm {...form} items={items} />
    </FormDialogFrame>
  );
}

function VolumeDataForm({
  items,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { items: ReadingQueueItemView[] }) {
  const t = useTranslations("readingQueue.volumeModal");
  const tForm = useTranslations("common.form");
  const tFormat = useTranslations("books.format.options");

  const [seed] = useState(() => volumeSeed(items));
  const [metaByBookId, setMetaByBookId] = useState<ReadonlyMap<string, VolumeRowMeta>>(
    seed.metaByBookId,
  );
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState<Nullable<BooksControllerListFormatItem>>(null);
  const [rowFailures, setRowFailures] = useState<ReadonlyMap<string, RowFailure>>(new Map());
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const bulkUpdate = useBulkUpdatePagesCount();
  const readFreshBook = useReadFreshBook();
  const readFreshQueue = useReadFreshReadingQueue();
  const outcome = useSubmissionOutcome();

  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setValue,
  } = useForm<VolumeFormValues>({
    defaultValues: { rows: seed.rows },
    mode: "onTouched",
    resolver: zodResolver(
      buildVolumeSchema({
        messages: {
          belowCurrentPage: (currentPage) => t("errors.belowCurrentPage", { count: currentPage }),
          invalidNumber: t("errors.invalidNumber"),
          tooBig: t("errors.tooBig", { max: PAGES_COUNT_RANGE.max }),
          tooSmall: t("errors.tooSmall"),
        },
        metaByBookId,
      }),
    ),
    reValidateMode: "onChange",
    shouldFocusError: false,
  });

  const { fields, remove } = useFieldArray({ control, name: "rows" });

  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  const normalizedQuery = search.trim().toLowerCase();
  const filterState = { ...EMPTY_QUEUE_FILTERS, format: format === null ? [] : [format] };
  const showFilters = fields.length > FILTERS_ROW_THRESHOLD;

  const shownRows = fields.flatMap((field, index) => {
    const meta = metaByBookId.get(field.bookId);
    if (meta === undefined) return [];
    const failure = rowFailures.get(field.bookId) ?? null;
    const needsAttention = failure !== null || errors.rows?.[index]?.pagesCount !== undefined;
    return [{ failure, field, index, isVisible: needsAttention || matchesFilters(meta), meta }];
  });
  const hasVisibleRows = shownRows.some(({ isVisible }) => isVisible);
  const showUnavailableHint = shownRows.some(
    ({ isVisible, meta }) => isVisible && canMarkUnavailable(meta.item.book),
  );

  function matchesFilters(meta: VolumeRowMeta): boolean {
    if (!showFilters) return true;
    if (normalizedQuery !== "" && !matchesQueueSearch(meta.item, normalizedQuery)) return false;
    return matchesQueueFilters(meta.item.book, filterState);
  }

  async function writeRows(sentRows: VolumeRowValue[]): Promise<VolumeWrite> {
    const result = await bulkUpdate.mutateAsync({ items: toPagesCountItems(sentRows) });
    const freshBooks = new Map<string, BookView>();
    const failed = await Promise.all(
      result.failed.map(async (failure) => {
        if (failure.reason === "not_found") return failure;
        try {
          freshBooks.set(failure.bookId, await readFreshBook(failure.bookId));
          return failure;
        } catch (error) {
          return isApiErrorStatus(error, HTTP_STATUS.notFound)
            ? { ...failure, reason: "not_found" as const }
            : failure;
        }
      }),
    );
    return { freshBooks, result: { ...result, failed } };
  }

  function settleRows({
    sentRows,
    write: { freshBooks, result },
  }: {
    sentRows: VolumeRowValue[];
    write: VolumeWrite;
  }): VolumeRowValue[] {
    const sentById = new Map(sentRows.map((row) => [row.bookId, row]));
    const failures = new Map<string, RowFailure>();
    const missingIds = new Set<string>();
    for (const { bookId, reason } of result.failed) {
      if (reason === "not_found") missingIds.add(bookId);
      else failures.set(bookId, reason);
    }

    const isSettled = (row: VolumeRowValue) => {
      if (missingIds.has(row.bookId)) return true;
      const sent = sentById.get(row.bookId);
      return (
        sent !== undefined &&
        result.updated.includes(row.bookId) &&
        isVolumeRowUntouched({ current: row, sent })
      );
    };

    const rows = getValues("rows");
    rows.forEach((row, index) => {
      const fresh = freshBooks.get(row.bookId);
      if (fresh !== undefined) setValue(`rows.${index}.expectedUpdatedAt`, fresh.updatedAt);
    });
    setMetaByBookId(
      (current) =>
        new Map(
          [...current].map(([bookId, meta]) => {
            const book = freshBooks.get(bookId);
            return [bookId, book === undefined ? meta : refreshVolumeMeta({ book, meta })];
          }),
        ),
    );
    setRowFailures(failures);

    const settledIndexes = rows.flatMap((row, index) => (isSettled(row) ? [index] : []));
    const remaining = rows.filter((row) => !isSettled(row));
    if (settledIndexes.length > 0) remove(settledIndexes);
    return remaining;
  }

  async function readSavedRows(sentRows: VolumeRowValue[]): Promise<VolumeWrite> {
    const { items: queued } = await readFreshQueue();
    const freshBooks = new Map(queued.map(({ book }) => [book.id, book]));
    const updated = sentRows.flatMap((row) => {
      const book = freshBooks.get(row.bookId);
      return book !== undefined && isVolumeRowSaved({ book, row }) ? [row.bookId] : [];
    });
    return { freshBooks, result: { failed: [], updated } };
  }

  function announce({ failed, updated }: BulkPagesCountResult) {
    if (updated.length === 0) {
      toast.error(t("errors.notSaved"));
      return;
    }
    toast.success(failed.length === 0 ? t("saved") : t("savedPartial", { count: updated.length }));
  }

  function finish({
    hasLaterInput,
    sentRows,
    write,
  }: {
    hasLaterInput: boolean;
    sentRows: VolumeRowValue[];
    write: VolumeWrite;
  }) {
    const { failed, updated } = write.result;
    const remaining = settleRows({ sentRows, write });
    if (remaining.length === 0 && updated.length > 0) {
      toast.success(t("saved"));
      onDone();
      return;
    }
    const missingCount = failed.filter(({ reason }) => reason === "not_found").length;
    if (missingCount > 0) setFormError(t("errors.notFound", { count: missingCount }));
    setHasUnsavedLaterInput(hasLaterInput && remaining.some(isVolumeRowFilled));
    if (updated.length === 0) toast.error(t("errors.notSaved"));
    else toast.success(t("savedPartial", { count: updated.length }));
  }

  function save(values: VolumeFormValues) {
    const sentRows = values.rows.filter(isVolumeRowFilled);
    if (sentRows.length === 0 || isRepeatUnsafe(outcome.notice)) return;
    setRowFailures(new Map());
    setHasUnsavedLaterInput(false);
    if (sentRows.length > QUEUE_VOLUME_BULK_MAX) {
      setFormError(t("errors.tooMany", { max: QUEUE_VOLUME_BULK_MAX }));
      return;
    }
    setFormError(null);

    let confirmed: VolumeWrite = { freshBooks: new Map(), result: { failed: [], updated: [] } };
    void outcome.submit({
      onRejected: ({ isMounted }) => {
        if (isMounted) setFormError(t("errors.generic"));
        else toast.error(t("errors.generic"));
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        const write = result ?? confirmed;
        if (isMounted) finish({ hasLaterInput, sentRows, write });
        else announce(write.result);
      },
      readInput: () => getValues("rows").filter(isVolumeRowFilled),
      verify: async () => {
        confirmed = await readSavedRows(sentRows);
        if (confirmed.result.updated.length === sentRows.length) return true;
        settleRows({ sentRows, write: { freshBooks: new Map(), result: confirmed.result } });
        return false;
      },
      write: () => writeRows(sentRows),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        {showUnavailableHint ? (
          <p className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            <UiIcon aria-hidden className="mt-px shrink-0" name="info" size={14} />
            {t("unavailableHint")}
          </p>
        ) : null}

        {showFilters ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label={t("searchLabel")}
              className="h-10 sm:flex-1"
              isClearable
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => setSearch("")}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
              placeholder={t("searchPlaceholder")}
              type="search"
              value={search}
            />
            <Select
              onValueChange={(next) =>
                setFormat(LIBRARY_FORMAT_VALUES.find((value) => value === next) ?? null)
              }
              value={format ?? "all"}
            >
              <SelectTrigger
                aria-label={t("formatLabel")}
                className="w-full data-[size=default]:h-10 sm:w-44"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("formatAll")}</SelectItem>
                {LIBRARY_FORMAT_VALUES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {tFormat(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {fields.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : hasVisibleRows ? null : (
          <p className="text-sm text-muted-foreground">{t("noResults")}</p>
        )}

        <ul className="flex flex-col gap-3">
          {shownRows.map(({ failure, field, index, isVisible, meta }) => (
            <VolumeRow
              control={control}
              failure={failure}
              hidden={!isVisible}
              index={index}
              key={field.id}
              meta={meta}
              register={register}
              setValue={setValue}
            />
          ))}
        </ul>

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasUnsavedLaterInput ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <VolumeFooter
        control={control}
        isBusy={outcome.isBusy}
        isRepeatBlocked={isRepeatUnsafe(outcome.notice)}
        isUnresolved={outcome.isUnresolved}
        onCancel={onCancel}
        onDraftChange={onDraftChange}
      />
    </FormDialogForm>
  );
}

function VolumeFooter({
  control,
  isBusy,
  isRepeatBlocked,
  isUnresolved,
  onCancel,
  onDraftChange,
}: Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  control: Control<VolumeFormValues>;
  isBusy: boolean;
  isRepeatBlocked: boolean;
  isUnresolved: boolean;
}) {
  const t = useTranslations("readingQueue.volumeModal");
  const tForm = useTranslations("common.form");
  const rows = useWatch({ control, name: "rows" });
  const filled = rows.filter(isVolumeRowFilled).length;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: filled > 0,
    isPending: isBusy,
    isUnresolved,
  });

  return (
    <FormDialogFooter
      hint={filled === 0 ? tForm("noChanges") : undefined}
      isBusy={isBusy}
      isSubmitDisabled={filled === 0 || isRepeatBlocked}
      onCancel={onCancel}
      submitLabel={t("submit")}
    >
      <p className="text-xs text-muted-foreground tabular-nums">
        {t("progress", { filled, total: rows.length })}
      </p>
    </FormDialogFooter>
  );
}

function VolumeRow({
  control,
  failure,
  hidden,
  index,
  meta,
  register,
  setValue,
}: {
  control: Control<VolumeFormValues>;
  failure: Nullable<RowFailure>;
  hidden: boolean;
  index: number;
  meta: VolumeRowMeta;
  register: UseFormRegister<VolumeFormValues>;
  setValue: UseFormSetValue<VolumeFormValues>;
}) {
  const t = useTranslations("readingQueue.volumeModal");
  const pagesId = useId();
  const unavailableId = useId();
  const errorId = useId();
  const failureId = useId();

  const { errors } = useFormState({ control, name: `rows.${index}.pagesCount` });
  const error = errors.rows?.[index]?.pagesCount;
  const unavailable = useWatch({ control, name: `rows.${index}.unavailable` });
  const { book } = meta.item;

  const describedBy = [error === undefined ? null : errorId, failure === null ? null : failureId]
    .filter((value) => value !== null)
    .join(" ");

  return (
    <li
      className={cn(
        "flex flex-col gap-2.5 rounded-lg border border-border p-3",
        failure !== null && "border-destructive/40 bg-destructive/5",
        hidden && "hidden",
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <TooltipHint label={book.title}>
          <p className="truncate text-sm font-medium text-ink">{book.title}</p>
        </TooltipHint>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <UiIcon
            aria-hidden
            name={meta.reason === "invalid_progress" ? "alert-triangle" : "help-circle"}
            size={13}
          />
          {t(REASON_KEYS[meta.reason])}
          {meta.currentPage > 0 ? ` · ${t("currentPage", { count: meta.currentPage })}` : ""}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={pagesId}>{t("pagesLabel")}</Label>
          <Input
            aria-describedby={describedBy === "" ? undefined : describedBy}
            aria-invalid={error !== undefined}
            className="h-10 w-32"
            disabled={unavailable}
            id={pagesId}
            inputMode="numeric"
            max={PAGES_COUNT_RANGE.max}
            min={PAGES_COUNT_RANGE.min}
            onKeyDown={blockNegativeNumberKeys}
            onPaste={blockNegativeNumberPaste}
            placeholder={t("pagesPlaceholder")}
            step={1}
            type="number"
            {...register(`rows.${index}.pagesCount`)}
          />
        </div>

        {canMarkUnavailable(book) || unavailable ? (
          <Controller
            control={control}
            name={`rows.${index}.unavailable`}
            render={({ field }) => (
              <label
                className="flex cursor-pointer items-center gap-2 pb-2.5"
                htmlFor={unavailableId}
              >
                <Checkbox
                  checked={field.value}
                  id={unavailableId}
                  onCheckedChange={(checked) => {
                    const next = checked === true;
                    field.onChange(next);
                    if (next) setValue(`rows.${index}.pagesCount`, "", { shouldValidate: true });
                  }}
                />
                <span className="text-sm text-foreground">{t("unavailableLabel")}</span>
              </label>
            )}
          />
        ) : null}
      </div>

      <FieldError error={error} id={errorId} />

      {failure === null ? null : (
        <p className="inline-flex items-center gap-1.5 text-xs text-destructive" id={failureId}>
          <UiIcon aria-hidden name="alert-circle" size={13} />
          <span>
            {failure === "stale"
              ? t("failure.stale")
              : t("errors.belowCurrentPage", { count: meta.currentPage })}
            {failure === "stale" && book.pagesCount !== null
              ? ` ${t("failure.current", { count: book.pagesCount })}`
              : null}
          </span>
        </p>
      )}
    </li>
  );
}
