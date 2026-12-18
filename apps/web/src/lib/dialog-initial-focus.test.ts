import { afterEach, describe, expect, it, vi } from "vitest";

import { screen, userEvent, waitFor } from "@/test-utils";

import {
  focusDialogContent,
  focusFirstDialogField,
  keepFocusInDialogWhileDisabled,
} from "./dialog-initial-focus";

const CONTENT_NAME = "Редагування книги";

function mountDialogContent(markup: string) {
  const content = document.createElement("div");
  content.setAttribute("role", "dialog");
  content.setAttribute("aria-label", CONTENT_NAME);
  content.tabIndex = -1;
  content.innerHTML = markup;
  document.body.append(content);
  return content;
}

function openAutoFocus(
  content: HTMLElement,
  listener: (event: Event) => void = focusFirstDialogField,
) {
  const event = new Event("openautofocus", { cancelable: true });
  content.addEventListener("openautofocus", listener);
  content.dispatchEvent(event);
  return event;
}

function stubPointer(pointer: "coarse" | "fine") {
  vi.stubGlobal("matchMedia", (media: string) => ({
    addEventListener: vi.fn(),
    matches: media === `(pointer: ${pointer})`,
    media,
    removeEventListener: vi.fn(),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("focusFirstDialogField with a fine pointer", () => {
  it("focuses the first enabled visible field, past a hidden input, a disabled field and a hidden section", () => {
    stubPointer("fine");
    const content = mountDialogContent(`
      <input type="hidden" name="id" value="1" />
      <input aria-label="Назва" disabled />
      <div hidden><input aria-label="Серія" /></div>
      <input aria-label="Автор" />
      <button type="submit">Зберегти</button>
    `);

    openAutoFocus(content);

    expect(screen.getByRole("textbox", { name: "Автор" })).toHaveFocus();
  });

  it("focuses the checked radio of a roving radio group", () => {
    stubPointer("fine");
    const content = mountDialogContent(`
      <div role="radiogroup" aria-label="Формат">
        <button type="button" role="radio" aria-checked="false" aria-label="Паперова" tabindex="-1"></button>
        <button type="button" role="radio" aria-checked="true" aria-label="Електронна" tabindex="0"></button>
      </div>
      <input aria-label="Автор" />
    `);

    openAutoFocus(content);

    expect(screen.getByRole("radio", { name: "Електронна" })).toHaveFocus();
  });

  it("cancels the default open focus", () => {
    stubPointer("fine");
    const content = mountDialogContent(`<input aria-label="Автор" />`);

    const event = openAutoFocus(content);

    expect(event.defaultPrevented).toBe(true);
  });
});

describe("focusFirstDialogField with a coarse pointer", () => {
  it("skips text, number and date inputs and the textarea for the first field that opens no keyboard", () => {
    stubPointer("coarse");
    const content = mountDialogContent(`
      <input aria-label="Назва" />
      <input type="number" aria-label="Сторінки" />
      <input type="date" aria-label="Дата покупки" />
      <textarea aria-label="Нотатка"></textarea>
      <input type="checkbox" aria-label="Улюблена" />
      <button type="submit">Зберегти</button>
    `);

    openAutoFocus(content);

    expect(screen.getByRole("checkbox", { name: "Улюблена" })).toHaveFocus();
  });

  it("falls back to the first enabled button when every field opens the keyboard", () => {
    stubPointer("coarse");
    const content = mountDialogContent(`
      <input aria-label="Назва" />
      <textarea aria-label="Нотатка"></textarea>
      <button type="button" disabled>Видалити</button>
      <button type="button">Скасувати</button>
      <button type="submit">Зберегти</button>
    `);

    openAutoFocus(content);

    expect(screen.getByRole("button", { name: "Скасувати" })).toHaveFocus();
  });

  it("focuses the dialog content when it holds only typing fields and no button", () => {
    stubPointer("coarse");
    const content = mountDialogContent(`<input aria-label="Назва" />`);

    openAutoFocus(content);

    expect(screen.getByRole("dialog", { name: CONTENT_NAME })).toHaveFocus();
  });
});

describe("keepFocusInDialogWhileDisabled", () => {
  function mountGuardedSaveForm() {
    const content = mountDialogContent(`
      <button type="button">Скасувати</button>
      <input aria-label="Назва" />
      <button type="submit">Зберегти</button>
    `);
    openAutoFocus(content, keepFocusInDialogWhileDisabled);
    return content;
  }

  function settleMutations() {
    return new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  async function parkFocusOfDisabledSave() {
    const save = screen.getByRole("button", { name: "Зберегти" });
    await userEvent.click(save);
    save.setAttribute("disabled", "");
    await waitFor(() => expect(screen.getByRole("dialog", { name: CONTENT_NAME })).toHaveFocus());
    return save;
  }

  it("moves focus to the dialog content when the focused button becomes disabled", async () => {
    mountGuardedSaveForm();
    const save = screen.getByRole("button", { name: "Зберегти" });
    await userEvent.click(save);

    save.setAttribute("disabled", "");

    await waitFor(() => expect(screen.getByRole("dialog", { name: CONTENT_NAME })).toHaveFocus());
  });

  it("returns focus to the same button when it is enabled again while focus waits on the content", async () => {
    mountGuardedSaveForm();
    const save = await parkFocusOfDisabledSave();

    save.removeAttribute("disabled");

    await waitFor(() => expect(save).toHaveFocus());
  });

  it("focuses the first field when the waiting button left the dialog and the content changes again", async () => {
    stubPointer("fine");
    const content = mountGuardedSaveForm();
    const save = await parkFocusOfDisabledSave();

    save.remove();
    content.insertAdjacentHTML("beforeend", `<p role="alert">Не вдалося зберегти книгу</p>`);

    await waitFor(() => expect(screen.getByRole("textbox", { name: "Назва" })).toHaveFocus());
  });

  it("leaves focus on the control the user moved to when the waiting button is enabled again", async () => {
    mountGuardedSaveForm();
    const save = await parkFocusOfDisabledSave();
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));

    save.removeAttribute("disabled");
    await settleMutations();

    expect(screen.getByRole("button", { name: "Скасувати" })).toHaveFocus();
  });

  it("forgets the waiting button once the user moves away, even after focus returns to the content", async () => {
    mountGuardedSaveForm();
    const save = await parkFocusOfDisabledSave();
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    await userEvent.click(screen.getByRole("dialog", { name: CONTENT_NAME }));

    save.removeAttribute("disabled");
    await settleMutations();

    expect(screen.getByRole("dialog", { name: CONTENT_NAME })).toHaveFocus();
  });

  it("keeps focus in place when a button that no longer holds focus becomes disabled", async () => {
    mountGuardedSaveForm();
    const save = screen.getByRole("button", { name: "Зберегти" });
    await userEvent.click(save);
    await userEvent.click(screen.getByRole("textbox", { name: "Назва" }));

    save.setAttribute("disabled", "");
    await settleMutations();

    expect(screen.getByRole("textbox", { name: "Назва" })).toHaveFocus();
  });
});

describe("focusDialogContent", () => {
  it("cancels the default open focus", () => {
    const content = mountDialogContent(`<input aria-label="Назва" />`);

    const event = openAutoFocus(content, focusDialogContent);

    expect(event.defaultPrevented).toBe(true);
  });

  it("focuses the dialog content instead of its first field", () => {
    const content = mountDialogContent(`<input aria-label="Назва" />`);

    openAutoFocus(content, focusDialogContent);

    expect(screen.getByRole("dialog", { name: CONTENT_NAME })).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Назва" })).not.toHaveFocus();
  });

  it("moves focus to the dialog content when the focused button becomes disabled", async () => {
    const content = mountDialogContent(`<button type="submit">Зберегти</button>`);
    openAutoFocus(content, focusDialogContent);
    const save = screen.getByRole("button", { name: "Зберегти" });
    await userEvent.click(save);

    save.setAttribute("disabled", "");

    await waitFor(() => expect(screen.getByRole("dialog", { name: CONTENT_NAME })).toHaveFocus());
  });
});
