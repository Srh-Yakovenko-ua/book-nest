"use client";

import type { CreateBookOrderInput, Nullable } from "@app/shared";

import {
  CreateBookOrderInputSchema,
  ORDER_FINANCIAL_MESSAGES,
  validateOrderFinancials,
} from "@app/shared";
import { useTranslations } from "next-intl";
import { useEffect, useReducer, useRef, useState } from "react";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { StoreAutocomplete } from "@/features/books/components/store-autocomplete";
import { useDeliveryErrorText } from "@/features/books/hooks/use-delivery-error-text";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useDialogReturnFocus } from "@/hooks/use-dialog-return-focus";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useFieldIssueMessages } from "@/hooks/use-localized-resolver";
import { ApiError } from "@/lib/http-client";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useCreateBookOrder } from "../api/use-create-book-order";
import { useReadActiveOrderOfBook } from "../api/use-read-fresh-order";
import { useDeliverySubmission } from "../hooks/use-delivery-submission";
import {
  type CreateBookOrderDraft,
  type CreateBookOrderDraftAction,
  createBookOrderDraftReducer,
  EMPTY_CREATE_BOOK_ORDER_DRAFT,
  type FinancialMode,
  hasCreateBookOrderInput,
  hasMoneyInput,
  hasShipmentInput,
  losesInputInMode,
  optionalNumber,
  toCreateBookOrderInput,
} from "../model/create-book-order-draft";
import {
  clientDraftErrors,
  type DraftErrors,
  type DraftServerError,
  serverDraftErrors,
  standingServerErrors,
  wasOrderCreatedFrom,
} from "../model/create-order-issues";
import { CreateOrderBookPickerView } from "./create-order-book-picker-view";
import { BOOKS_FIELD_ID, CreateOrderBooksSection } from "./create-order-books-section";
import { CreateOrderCostSection } from "./create-order-cost-section";
import { ADD_SHIPMENT_ID, CreateOrderShippingSection } from "./create-order-shipping-section";
import { DeliveryFormNotices } from "./delivery-form-notices";
import {
  Field,
  FormSection,
  invalidProps,
  LabeledDateField,
  NoteField,
  TextField,
} from "./order-dialog-parts";

const STORE_FIELD_ID = "order-store";

export type CreateOrderView = "books" | "form";

type CreateBookOrderFormProps = FormDialogControls & {
  onCreateBook: () => void;
  onViewChange: (view: CreateOrderView) => void;
  view: CreateOrderView;
};

type DroppedBranch = "freeDelivery" | "option" | "shippingOff";

export function CreateBookOrderForm({
  onCancel,
  onCreateBook,
  onDone,
  onDraftChange,
  onViewChange,
  view,
}: CreateBookOrderFormProps) {
  const t = useTranslations("delivery.createOrder");
  const tErrors = useTranslations("books.details.delivery.errors");
  const tForm = useTranslations("common.form");
  const messages = useFieldIssueMessages();
  const deliveryErrorText = useDeliveryErrorText();
  const createBookOrder = useCreateBookOrder();
  const readActiveOrderOfBook = useReadActiveOrderOfBook();
  const submission = useDeliverySubmission({ onDone });
  const [draft, dispatch] = useReducer(createBookOrderDraftReducer, EMPTY_CREATE_BOOK_ORDER_DRAFT);
  const [attempt, setAttempt] = useState(0);
  const [serverErrors, setServerErrors] = useState<DraftServerError[]>([]);
  const [branch, setBranch] = useState<DroppedBranch>("freeDelivery");
  const [isBranchPromptOpen, setBranchPromptOpen] = useState(false);
  const returnFocusToBranch = useDialogReturnFocus({ open: isBranchPromptOpen });
  const formRef = useRef<HTMLFormElement>(null);
  const isLeavingPickerRef = useRef(false);
  const isShipmentRemovedRef = useRef(false);
  const latestDraftRef = useRef(draft);
  const { books, financialMode, order, shipments, shipmentToRemoveId, submitAttempted } = draft;
  const shipmentToRemove = shipments.find(({ id }) => id === shipmentToRemoveId) ?? null;
  const returnFocusAfterRemoval = useDialogReturnFocus({
    onCloseAutoFocus: focusAddShipmentAfterRemoval,
    open: shipmentToRemove !== null,
  });
  const shipmentToRemoveNumber = shipments.findIndex(({ id }) => id === shipmentToRemoveId) + 1;
  const shapeCheck = validateOrderFinancials({
    deliveryPrice: optionalNumber(order.deliveryPrice),
    discount: optionalNumber(order.discount),
    isFree: order.isFree,
    itemPrices: books.map(({ price }) => optionalNumber(price)),
    totalAmount: optionalNumber(order.totalAmount),
  });
  const currency = order.currency === "" ? "UAH" : order.currency;
  const parsedDraft = CreateBookOrderInputSchema.safeParse(inputOf(draft));
  const clientErrors = clientDraftErrors({
    draft,
    issues: parsedDraft.error?.issues ?? [],
    texts: {
      booksRequired: t("validation.booksRequired"),
      currencyRequired: t("validation.currencyRequired"),
      expectedBeforeOrder: t("validation.expectedBeforeOrder"),
      itemPricesRequired: t("validation.itemPricesRequired"),
      messages,
      negativeTotal: t("validation.negativeTotal"),
      orderDateInFuture: t("validation.orderDateInFuture"),
      positiveTotal: t("validation.positiveTotal"),
      shipmentBooksRequired: t("validation.shipmentBooksRequired"),
      storeRequired: t("validation.storeRequired"),
      totalRequired: t("validation.totalRequired"),
      trackingUrl: tErrors("trackingUrl"),
    },
  });
  const hasClientErrors = Object.keys(clientErrors).length > 0;
  const errors: DraftErrors = {
    ...standingServerErrors({ draft, errors: serverErrors }),
    ...(submitAttempted ? clientErrors : {}),
  };
  const unplacedError =
    submitAttempted && !parsedDraft.success && !hasClientErrors ? t("validation.invalid") : null;
  const isSubmitDisabled = submission.hasUnsavedLaterInput || submission.isRepeatUnsafe;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: hasCreateBookOrderInput(draft),
    isPending: submission.isBusy,
    isUnresolved: submission.isUnresolved,
  });
  useInvalidFieldFocus({ attempt, containerRef: formRef, isBusy: submission.isBusy });

  useEffect(() => {
    latestDraftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    if (view !== "form" || !isLeavingPickerRef.current) return;
    isLeavingPickerRef.current = false;
    document.getElementById(BOOKS_FIELD_ID.add)?.focus();
  }, [view]);

  function askToDrop(dropped: DroppedBranch) {
    setBranch(dropped);
    setBranchPromptOpen(true);
  }

  function changeFree(isFree: boolean) {
    if (isFree && hasMoneyInput(draft)) askToDrop("freeDelivery");
    else dispatch({ isFree, type: "freeChanged" });
  }

  function changeFinancialMode(mode: FinancialMode) {
    if (mode === financialMode) return;
    if (losesInputInMode({ draft, mode })) askToDrop("option");
    else dispatch({ mode, type: "financialModeChanged" });
  }

  function disableShipping() {
    if (hasShipmentInput(shipments)) askToDrop("shippingOff");
    else dispatch({ type: "shippingDisabled" });
  }

  function dropBranch() {
    switch (branch) {
      case "freeDelivery":
        dispatch({ isFree: true, type: "freeChanged" });
        return;
      case "option":
        dispatch({
          mode: financialMode === "items" ? "total" : "items",
          type: "financialModeChanged",
        });
        return;
      case "shippingOff":
        dispatch({ type: "shippingDisabled" });
    }
  }

  function explainRejection(error: unknown): Nullable<string> {
    const rejected = serverDraftErrors({
      draft,
      fieldErrors: error instanceof ApiError ? (error.fieldErrors ?? []) : [],
      message: tForm("errors.invalidValue"),
    });
    setServerErrors(rejected.errors);
    return rejected.isFullyHandled ? null : deliveryErrorText(error);
  }

  function submit() {
    dispatch({ type: "submitAttempted" });
    setAttempt((current) => current + 1);
    setServerErrors([]);
    submission.setFormError(null);
    if (hasClientErrors || !parsedDraft.success) return;
    save(parsedDraft.data);
  }

  function save(input: CreateBookOrderInput) {
    submission.save({
      announce: ({ result }) =>
        linkSavedToast({ toastId: toast.success(t("toast.success")), write: result }),
      explain: explainRejection,
      readInput: () => inputOf(latestDraftRef.current),
      verify: async () => {
        const [firstItem] = input.items;
        if (firstItem === undefined) return false;
        const saved = await readActiveOrderOfBook(firstItem.bookId);
        return saved !== null && wasOrderCreatedFrom({ input, order: saved });
      },
      write: () => createBookOrder.mutateAsync(input),
    });
  }

  function focusAddShipmentAfterRemoval(event: Event) {
    if (!isShipmentRemovedRef.current) return;
    isShipmentRemovedRef.current = false;
    event.preventDefault();
    const target =
      document.getElementById(ADD_SHIPMENT_ID) ?? document.getElementById(BOOKS_FIELD_ID.add);
    target?.focus();
  }

  function closePicker(action: CreateBookOrderDraftAction) {
    dispatch(action);
    isLeavingPickerRef.current = true;
    onViewChange("form");
  }

  if (view === "books") {
    return (
      <CreateOrderBookPickerView
        onBack={() => {
          closePicker({ type: "pickerSelectionDiscarded" });
        }}
        onCreateBook={onCreateBook}
        onDone={() => {
          closePicker({ type: "pickerSelectionApplied" });
        }}
        onSelectedChange={(selected) =>
          dispatch({ books: selected, type: "pickerSelectionChanged" })
        }
        selected={draft.pickerSelection}
      />
    );
  }

  return (
    <FormDialogForm
      isBusy={submission.isBusy}
      onSubmit={() => {
        if (!isSubmitDisabled) submit();
      }}
      ref={formRef}
    >
      <FormDialogBody>
        <div className="flex flex-col gap-6">
          <FormSection description={t("order.description")} icon="cart" title={t("order.title")}>
            <div className="grid gap-4 sm:grid-cols-12">
              <Field
                className="sm:col-span-5"
                error={errors.storeName}
                id={STORE_FIELD_ID}
                label={t("order.store")}
                required
              >
                <StoreAutocomplete
                  describedBy={
                    invalidProps({ error: errors.storeName, id: STORE_FIELD_ID })[
                      "aria-describedby"
                    ]
                  }
                  id={STORE_FIELD_ID}
                  invalid={errors.storeName !== undefined}
                  label={t("order.store")}
                  onChange={(value) =>
                    dispatch({ field: "storeName", type: "orderFieldChanged", value })
                  }
                  placeholder={t("order.storePlaceholder")}
                  required
                  value={order.storeName}
                />
              </Field>
              <TextField
                className="sm:col-span-3"
                error={errors.orderNumber}
                id="order-number"
                label={t("order.number")}
                onChange={(value) =>
                  dispatch({ field: "orderNumber", type: "orderFieldChanged", value })
                }
                value={order.orderNumber}
              />
              <LabeledDateField
                className="sm:col-span-4"
                error={errors.orderDate}
                id="order-date"
                label={t("order.date")}
                onChange={(value) =>
                  dispatch({ field: "orderDate", type: "orderFieldChanged", value })
                }
                value={order.orderDate}
              />
            </div>
          </FormSection>

          <CreateOrderBooksSection
            books={books}
            currency={currency}
            dispatch={dispatch}
            errors={errors}
            financialMode={order.isFree ? "total" : financialMode}
            onOpenPicker={() => {
              dispatch({ type: "bookPickerOpened" });
              onViewChange("books");
            }}
          />

          <CreateOrderCostSection
            currency={currency}
            dispatch={dispatch}
            errors={errors}
            financialError={
              shapeCheck.error === ORDER_FINANCIAL_MESSAGES.negativeTotal
                ? t("validation.negativeTotal")
                : null
            }
            financialMode={financialMode}
            financials={shapeCheck.summary}
            onFreeChange={changeFree}
            onModeChange={changeFinancialMode}
            order={order}
          />

          <CreateOrderShippingSection
            books={books}
            dispatch={dispatch}
            errors={errors}
            onDisable={disableShipping}
            shipments={shipments}
            shipping={draft.shipping}
          />

          <NoteField
            error={errors.note}
            id="order-note"
            label={t("order.note")}
            onChange={(value) => dispatch({ field: "note", type: "orderFieldChanged", value })}
            value={order.note}
          />
        </div>
        <DeliveryFormNotices
          submission={{ ...submission, formError: submission.formError ?? unplacedError }}
        />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={submission.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={t("submit")}
      />
      <DiscardChangesDialog
        cancelLabel={tForm("branch.cancel")}
        confirmLabel={tForm("branch.confirm")}
        description={tForm(`branch.${branch}.description`)}
        onCloseAutoFocus={returnFocusToBranch}
        onConfirm={dropBranch}
        onOpenChange={setBranchPromptOpen}
        open={isBranchPromptOpen}
        title={tForm(`branch.${branch}.title`)}
      />
      <AlertDialog
        onOpenChange={(nextOpen) => {
          if (!nextOpen) dispatch({ type: "shipmentRemovalCancelled" });
        }}
        open={shipmentToRemove !== null}
      >
        <AlertDialogContent onCloseAutoFocus={returnFocusAfterRemoval} size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia>
              <UiIcon name="trash" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {t("shipments.removeConfirmTitle", { number: shipmentToRemoveNumber })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("shipments.removeConfirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("shipments.removeConfirmCancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClickCapture={() => {
                if (shipmentToRemove === null) return;
                isShipmentRemovedRef.current = true;
                dispatch({ shipmentId: shipmentToRemove.id, type: "shipmentRemoved" });
              }}
              variant="destructive"
            >
              {t("shipments.removeConfirmAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FormDialogForm>
  );
}

function inputOf({ books, order, shipments }: CreateBookOrderDraft): CreateBookOrderInput {
  return toCreateBookOrderInput({
    books: books.map(({ book, price }) => ({ bookId: book.id, price })),
    order,
    shipments,
  });
}
