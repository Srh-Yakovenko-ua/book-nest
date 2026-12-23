import type { BookCharacterView } from "@app/shared";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CharacterRevealControl } from "../model/character-spoiler";

import { makeBookCharacterView, makeCharacterDetails } from "../model/characters.fixtures";
import { useCharacterImpressionDialog } from "./use-character-impression-dialog";

const toastMock = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock("sonner", () => ({ toast: toastMock }));

type SentPatch = {
  body: unknown;
  path: string;
};

const impressions = messages.characters.page.hub.impressions;

const copy = {
  discard: messages.common.discardChanges,
  form: impressions.form,
  toast: impressions.toast,
  tooLong: impressions.form.errors.textTooLong.replace("{max}", "5000"),
} as const;

const scene = {
  appearance: makeBookCharacterView(),
  character: makeCharacterDetails(),
  openLabel: "Open impression form",
  patchPath: "/api/books/book-1/characters/char-1",
} as const;

const fields = {
  spoiler: () => screen.getByRole("switch", { name: copy.form.spoiler }),
  submit: () => screen.getByRole("button", { name: copy.form.submitCreate }),
  text: () => screen.getByRole("textbox", { name: copy.form.label }),
};

const CLOSE_WAYS = [
  { close: () => userEvent.keyboard("{Escape}"), name: "Escape" },
  {
    close: () => userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel })),
    name: "Cancel",
  },
];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function answerPatches(respond: () => Promise<Response>) {
  fetchMock.mockImplementation((input, init) =>
    init?.method === "PATCH"
      ? respond()
      : Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${String(input)}`)),
  );
}

function holdPatchResponse(): () => void {
  let release: (response: Response) => void = () => undefined;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  answerPatches(() => pending);
  return () => release(jsonResponse(makeCharacterDetails()));
}

function ImpressionDialogHarness({
  appearance,
  reveal,
}: {
  appearance: BookCharacterView;
  reveal: CharacterRevealControl;
}) {
  const impressionDialog = useCharacterImpressionDialog({
    appearance,
    character: scene.character,
    focusFallback: () => undefined,
    reveal,
  });

  return (
    <>
      <button onClick={(event) => impressionDialog.open(event.currentTarget)} type="button">
        {scene.openLabel}
      </button>
      {impressionDialog.dialog}
    </>
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function makeReveal() {
  return {
    conceal: vi.fn<CharacterRevealControl["conceal"]>(),
    hide: vi.fn<CharacterRevealControl["hide"]>(),
    isRevealed: vi.fn<CharacterRevealControl["isRevealed"]>(() => false),
    onReveal: vi.fn<CharacterRevealControl["onReveal"]>(() => Promise.resolve(true)),
    pending: null,
  } satisfies CharacterRevealControl;
}

async function openCreateForm() {
  const reveal = makeReveal();
  renderWithProviders(<ImpressionDialogHarness appearance={scene.appearance} reveal={reveal} />);
  await userEvent.click(screen.getByRole("button", { name: scene.openLabel }));
  await screen.findByRole("dialog", { name: copy.form.createTitle });
  return { reveal };
}

async function pasteImpression(text: string) {
  await userEvent.click(fields.text());
  await userEvent.paste(text);
}

function sentPatches(): SentPatch[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([input, init]) => {
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      return { body, path: new URL(String(input), "http://localhost").pathname };
    });
}

beforeEach(() => {
  answerPatches(() => Promise.resolve(jsonResponse(makeCharacterDetails())));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterImpressionFormDialog create form", () => {
  it("introduces the form with the character and the book", async () => {
    await openCreateForm();

    const dialog = screen.getByRole("dialog", { name: copy.form.createTitle });
    expect(dialog).toHaveAccessibleDescription(copy.form.description);
    expect(within(dialog).getByText(scene.character.name)).toBeInTheDocument();
    expect(within(dialog).getByText(scene.appearance.book.title)).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: messages.common.form.cancel }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: copy.form.submitCreate }),
    ).toBeInTheDocument();
  });

  it("focuses the empty impression field with a zero counter", async () => {
    await openCreateForm();

    await waitFor(() => expect(fields.text()).toHaveFocus());
    expect(fields.text()).toHaveValue("");
    expect(fields.text()).toHaveAccessibleDescription("0/5000");
  });

  it("offers an unchecked spoiler switch explained by its hint", async () => {
    await openCreateForm();

    expect(
      screen.getByRole("switch", { checked: false, name: copy.form.spoiler }),
    ).toHaveAccessibleDescription(copy.form.spoilerHint);
  });

  it("counts the characters as the user types", async () => {
    await openCreateForm();

    await userEvent.type(fields.text(), "Відьмак");

    expect(fields.text()).toHaveAccessibleDescription("7/5000");
  });
});

describe("CharacterImpressionFormDialog validation", () => {
  it("asks for the text when an empty impression is submitted", async () => {
    await openCreateForm();

    await userEvent.click(fields.submit());

    expect(await screen.findByText(copy.form.errors.textRequired)).toBeInTheDocument();
    expect(sentPatches()).toEqual([]);
  });

  it("treats an impression of spaces only as missing", async () => {
    await openCreateForm();

    await userEvent.type(fields.text(), "   ");

    expect(await screen.findByText(copy.form.errors.textRequired)).toBeInTheDocument();
    await userEvent.click(fields.submit());
    expect(sentPatches()).toEqual([]);
  });

  it("accepts an impression of exactly 5000 characters", async () => {
    await openCreateForm();

    await pasteImpression("я".repeat(5000));

    await waitFor(() => expect(fields.submit()).toBeEnabled());
    expect(screen.queryByText(copy.tooLong)).not.toBeInTheDocument();
  });

  it("names the limit and sends nothing at 5001 characters", async () => {
    await openCreateForm();

    await pasteImpression("я".repeat(5001));

    expect(await screen.findByText(copy.tooLong)).toBeInTheDocument();
    await userEvent.click(fields.submit());
    expect(sentPatches()).toEqual([]);
  });

  it("keeps every pasted character past the limit", async () => {
    const pasted = "я".repeat(5003);
    await openCreateForm();

    await pasteImpression(pasted);

    expect(fields.text()).toHaveValue(pasted);
    expect(screen.getByText("5003/5000")).toBeInTheDocument();
  });
});

describe("CharacterImpressionFormDialog saving", () => {
  it("sends only the trimmed impression with its line breaks and the spoiler flag", async () => {
    await openCreateForm();
    await pasteImpression("  Втомлений.\nАле чесний.  ");
    await userEvent.click(fields.spoiler());

    await userEvent.click(fields.submit());

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        {
          body: {
            personalImpression: "Втомлений.\nАле чесний.",
            personalImpressionIsSpoiler: true,
          },
          path: scene.patchPath,
        },
      ]),
    );
  });

  it("confirms the added impression and closes the form", async () => {
    await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await userEvent.click(fields.submit());

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(copy.toast.created));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("conceals only the impression field after saving it as a spoiler", async () => {
    const { reveal } = await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");
    await userEvent.click(fields.spoiler());

    await userEvent.click(fields.submit());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(reveal.conceal.mock.calls).toEqual([["personalImpression"]]);
    expect(reveal.onReveal).not.toHaveBeenCalled();
  });

  it("leaves the reveal state alone after saving an impression without spoilers", async () => {
    const { reveal } = await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await userEvent.click(fields.submit());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(reveal.conceal).not.toHaveBeenCalled();
  });

  it("disables Save while the impression is being saved", async () => {
    const releaseSave = holdPatchResponse();
    await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await userEvent.click(fields.submit());

    await waitFor(() => expect(sentPatches()).toHaveLength(1));
    expect(fields.submit()).toBeDisabled();
    await act(async () => releaseSave());
  });

  it("sends a single request when Save is double-clicked", async () => {
    const releaseSave = holdPatchResponse();
    await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await userEvent.dblClick(fields.submit());
    await act(async () => releaseSave());

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentPatches()).toHaveLength(1);
  });

  it("keeps the form open with the draft when the save is refused", async () => {
    answerPatches(() => Promise.resolve(jsonResponse({ message: "boom" }, 422)));
    await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await userEvent.click(fields.submit());

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.toast.createError);
    expect(screen.getByRole("dialog", { name: copy.form.createTitle })).toBeInTheDocument();
    expect(fields.text()).toHaveValue("Чесний.");
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("finishes as an ordinary save once a lost answer is read back as saved", async () => {
    const saved = makeCharacterDetails({
      appearances: [
        makeBookCharacterView({
          personalImpression: "Чесний.",
          personalImpressionIsSpoiler: false,
        }),
      ],
    });
    fetchMock.mockImplementation((_input, init) =>
      init?.method === "PATCH"
        ? Promise.reject(new TypeError("Failed to fetch"))
        : Promise.resolve(jsonResponse(saved)),
    );
    await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await userEvent.click(fields.submit());

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(copy.toast.created));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sentPatches()).toHaveLength(1);
  });

  it("keeps the draft and says the result is unknown when it cannot be read back", async () => {
    answerPatches(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await userEvent.click(fields.submit());

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(fields.submit()).toBeDisabled();
    expect(fields.text()).toHaveValue("Чесний.");
    expect(toastMock.success).not.toHaveBeenCalled();
  });
});

describe("CharacterImpressionFormDialog close guard", () => {
  it.each(CLOSE_WAYS)("asks before discarding a draft closed with $name", async ({ close }) => {
    await openCreateForm();
    await userEvent.type(fields.text(), "Чесний.");

    await close();

    expect(
      await screen.findByRole("alertdialog", { name: copy.discard.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { hidden: true, name: copy.form.label })).toHaveValue(
      "Чесний.",
    );
  });

  it.each(CLOSE_WAYS)("closes a clean form at once with $name", async ({ close }) => {
    await openCreateForm();

    await close();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
