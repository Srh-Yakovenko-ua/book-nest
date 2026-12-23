import "@testing-library/jest-dom/vitest";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useLocalizedResolver } from "@/hooks/use-localized-resolver";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "./form-dialog-frame";

const copy = messages.common;

const ProbeSchema = z.object({ name: z.string().trim().min(2, "English minimum") });

type ProbeValues = z.input<typeof ProbeSchema>;

function ChildDialog({ onSave }: { onSave: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const { form, frame } = useFormDialog({ onClose: () => setOpen(false), open });

  return (
    <>
      <button onClick={() => setOpen(true)} type="button">
        Open child
      </button>
      <FormDialogFrame {...frame} size="standard" title="Child">
        <ChildForm {...form} isBusy={false} onSave={onSave} />
      </FormDialogFrame>
    </>
  );
}

function ChildForm({
  isBusy,
  onCancel,
  onDraftChange,
  onSave,
}: FormDialogControls & { isBusy: boolean; onSave: (name: string) => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const {
    control,
    formState: { errors, submitCount },
    handleSubmit,
    register,
  } = useForm<ProbeValues>({
    defaultValues: { name: "" },
    resolver: useLocalizedResolver(ProbeSchema),
    shouldFocusError: false,
  });
  const name = useWatch({ control, name: "name" });
  useReportCloseGuardDraft(onDraftChange, { isDirty: name.trim() !== "", isPending: isBusy });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy });

  return (
    <FormDialogForm
      isBusy={isBusy}
      onSubmit={(event) => void handleSubmit((values) => onSave(values.name))(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <Input
          aria-invalid={errors.name !== undefined}
          aria-label="Child name"
          {...register("name")}
        />
        <FieldError error={errors.name} />
      </FormDialogBody>
      <FormDialogFooter isBusy={isBusy} onCancel={onCancel} submitLabel="Add child" />
    </FormDialogForm>
  );
}

function ParentPage({
  onChildSave,
  onParentSubmit,
}: Record<"onChildSave" | "onParentSubmit", () => void>) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onParentSubmit();
      }}
    >
      <input aria-label="Parent name" defaultValue="Draft" />
      <ChildDialog onSave={onChildSave} />
    </form>
  );
}

function PendingDialog({ onClose }: { onClose: () => void }) {
  const { form, frame } = useFormDialog({ onClose, open: true });

  return (
    <FormDialogFrame {...frame} size="standard" title="Pending">
      <ChildForm {...form} isBusy onSave={vi.fn()} />
    </FormDialogFrame>
  );
}

async function renderParentWithChild() {
  const onChildSave = vi.fn();
  const onParentSubmit = vi.fn();
  renderWithProviders(<ParentPage onChildSave={onChildSave} onParentSubmit={onParentSubmit} />);
  await userEvent.click(screen.getByRole("button", { name: "Open child" }));
  return { childDialog: await screen.findByRole("dialog"), onChildSave, onParentSubmit };
}

describe("FormDialogFrame nested in a parent form", () => {
  it("submits only the child, by button and by Enter", async () => {
    const { childDialog, onChildSave, onParentSubmit } = await renderParentWithChild();

    await userEvent.type(within(childDialog).getByLabelText("Child name"), "Марта{Enter}");
    await waitFor(() => expect(onChildSave).toHaveBeenCalledTimes(1));
    await userEvent.click(within(childDialog).getByRole("button", { name: "Add child" }));

    await waitFor(() => expect(onChildSave).toHaveBeenCalledTimes(2));
    expect(onParentSubmit).not.toHaveBeenCalled();
  });

  it("keeps an invalid child submit away from the parent and focuses the localized error", async () => {
    const { childDialog, onChildSave, onParentSubmit } = await renderParentWithChild();

    await userEvent.click(within(childDialog).getByRole("button", { name: "Add child" }));

    expect(await within(childDialog).findByText(copy.form.errors.required)).toBeInTheDocument();
    expect(within(childDialog).queryByText("English minimum")).not.toBeInTheDocument();
    await waitFor(() => expect(within(childDialog).getByLabelText("Child name")).toHaveFocus());
    expect(onChildSave).not.toHaveBeenCalled();
    expect(onParentSubmit).not.toHaveBeenCalled();
  });

  it("asks before dropping the child draft and keeps the parent values", async () => {
    const { childDialog } = await renderParentWithChild();

    await userEvent.type(within(childDialog).getByLabelText("Child name"), "Марта");
    await userEvent.keyboard("{Escape}");
    const prompt = within(await screen.findByRole("alertdialog"));
    await userEvent.click(prompt.getByRole("button", { name: copy.discardChanges.cancel }));
    expect(screen.getByLabelText("Child name")).toHaveValue("Марта");

    await userEvent.click(screen.getByRole("button", { name: copy.close }));
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: copy.discardChanges.confirm,
      }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Parent name")).toHaveValue("Draft");
    await waitFor(() => expect(screen.getByRole("button", { name: "Open child" })).toHaveFocus());
  });
});

describe("FormDialogFrame while saving", () => {
  it("cannot be closed or submitted again", async () => {
    const onClose = vi.fn();
    renderWithProviders(<PendingDialog onClose={onClose} />);
    const dialog = within(await screen.findByRole("dialog"));

    await userEvent.keyboard("{Escape}");

    expect(dialog.getByRole("button", { name: copy.close })).toBeDisabled();
    expect(dialog.getByRole("button", { name: copy.form.cancel })).toBeDisabled();
    expect(dialog.getByRole("button", { name: "Add child" })).toBeDisabled();
    expect(dialog.getByLabelText("Child name")).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
