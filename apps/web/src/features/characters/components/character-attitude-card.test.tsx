import type { BookCharacterView, CharacterDetailsView } from "@app/shared";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookCharacterView, makeCharacterDetails } from "../model/characters.fixtures";
import { CharacterAttitudeCard, CharacterBookAttitudeCard } from "./character-attitude-card";

type SentPatch = {
  body: unknown;
  path: string;
};

const copy = {
  attitude: messages.characters.attitude,
  card: messages.characters.page.hub.attitude,
  clear: messages.common.clear,
  updateError: messages.characters.toast.updateError,
} as const;

const toastMock = vi.hoisted(() =>
  Object.assign(vi.fn(), { error: vi.fn<(message: string) => void>(), success: vi.fn() }),
);

vi.mock("sonner", () => ({ toast: toastMock }));

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function answerPatchesWith(saved: CharacterDetailsView) {
  fetchMock.mockImplementation((input, init) =>
    init?.method === "PATCH"
      ? Promise.resolve(
          new Response(JSON.stringify(saved), {
            headers: { "Content-Type": "application/json" },
            status: 200,
          }),
        )
      : Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${String(input)}`)),
  );
}

function failPatches() {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "boom" }), {
        headers: { "Content-Type": "application/json" },
        status: 500,
      }),
    ),
  );
}

function holdPatchResponse(): (saved: CharacterDetailsView) => void {
  let release: (response: Response) => void = () => undefined;
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  fetchMock.mockImplementation((input, init) =>
    init?.method === "PATCH"
      ? pending
      : Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${String(input)}`)),
  );
  return (saved) =>
    release(
      new Response(JSON.stringify(saved), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
}

async function pickAttitude(select: HTMLElement, option: string) {
  await userEvent.click(select);
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

function sentPatches(): SentPatch[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([input, init]) => {
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      return { body, path: new URL(String(input), "http://localhost").pathname };
    });
}

function showCard(character: CharacterDetailsView, appearance?: BookCharacterView) {
  renderWithProviders(
    appearance === undefined ? (
      <CharacterAttitudeCard character={character} />
    ) : (
      <CharacterBookAttitudeCard appearance={appearance} character={character} />
    ),
  );
}

beforeEach(() => {
  answerPatchesWith(makeCharacterDetails());
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  toastMock.error.mockClear();
});

describe("CharacterAttitudeCard", () => {
  it("sends only the general attitude when it is chosen", async () => {
    showCard(makeCharacterDetails());

    await userEvent.click(screen.getByRole("combobox", { name: copy.card.global }));
    await userEvent.click(await screen.findByRole("option", { name: copy.attitude.like }));

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { globalAttitude: "like" }, path: "/api/characters/char-1" },
      ]),
    );
  });

  it("sends a null general attitude when it is cleared", async () => {
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));

    await userEvent.click(screen.getByRole("button", { name: copy.clear }));

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { globalAttitude: null }, path: "/api/characters/char-1" },
      ]),
    );
  });

  it("sends only the attitude of the book when one is chosen for it", async () => {
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());

    await userEvent.click(screen.getByRole("combobox", { name: copy.card.book }));
    await userEvent.click(await screen.findByRole("option", { name: copy.attitude.distrust }));

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { attitude: "distrust" }, path: "/api/books/book-1/characters/char-1" },
      ]),
    );
  });

  it("sends a null attitude of the book when it goes back to the profile one", async () => {
    showCard(
      makeCharacterDetails({ globalAttitude: "neutral" }),
      makeBookCharacterView({ attitude: "like" }),
    );

    await userEvent.click(screen.getByRole("combobox", { name: copy.card.book }));
    await userEvent.click(await screen.findByRole("option", { name: "Як у загальному профілі" }));

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { attitude: null }, path: "/api/books/book-1/characters/char-1" },
      ]),
    );
  });

  it.each<{ globalAttitude: CharacterDetailsView["globalAttitude"]; hint: string }>([
    { globalAttitude: null, hint: copy.card.inheritedUnset },
    {
      globalAttitude: "neutral",
      hint: copy.card.inheritedCurrent.replace("{attitude}", copy.attitude.neutral),
    },
  ])(
    "names the inherited choice and says the profile attitude under it when it is $globalAttitude",
    ({ globalAttitude, hint }) => {
      showCard(makeCharacterDetails({ globalAttitude }), makeBookCharacterView());
      const bookSelect = screen.getByRole("combobox", { name: "Ставлення в цій книзі" });

      expect(bookSelect).toHaveTextContent("Як у загальному профілі");
      expect(bookSelect).toHaveAccessibleDescription(hint);
      expect(screen.getByText(hint)).toBeVisible();
    },
  );

  it("announces the hint of the book attitude politely as it changes", () => {
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());

    expect(
      screen.getByText(copy.card.inheritedCurrent.replace("{attitude}", copy.attitude.neutral)),
    ).toHaveAttribute("aria-live", "polite");
  });

  it.each<{ globalAttitude: CharacterDetailsView["globalAttitude"] }>([
    { globalAttitude: null },
    { globalAttitude: "neutral" },
  ])(
    "explains that an attitude of the book overrides the general $globalAttitude",
    ({ globalAttitude }) => {
      showCard(
        makeCharacterDetails({ globalAttitude }),
        makeBookCharacterView({ attitude: "like" }),
      );
      const bookSelect = screen.getByRole("combobox", { name: "Ставлення в цій книзі" });

      expect(bookSelect).toHaveTextContent("Подобається");
      expect(bookSelect).toHaveAccessibleDescription(
        copy.card.overrideCurrent.replace("{attitude}", copy.attitude.like),
      );
    },
  );

  it("offers only the general attitude on the character card", () => {
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));

    expect(screen.getByRole("combobox", { name: copy.card.global })).toHaveTextContent(
      copy.attitude.neutral,
    );
    expect(screen.queryByRole("combobox", { name: copy.card.book })).not.toBeInTheDocument();
  });

  it("offers the general and the book attitude in one card on the book page", () => {
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());

    expect(screen.getAllByRole("heading", { name: copy.card.title })).toHaveLength(1);
    expect(screen.getByRole("combobox", { name: copy.card.global })).toHaveTextContent(
      copy.attitude.neutral,
    );
    expect(screen.getByRole("combobox", { name: copy.card.book })).toHaveTextContent(
      copy.card.inherit,
    );
    expect(screen.getByRole("button", { name: copy.clear })).toBeInTheDocument();
  });

  it("shows the saved attitude of the book again when its save fails", async () => {
    failPatches();
    showCard(
      makeCharacterDetails({ globalAttitude: "neutral" }),
      makeBookCharacterView({ attitude: "like" }),
    );
    const trigger = screen.getByRole("combobox", { name: copy.card.book });

    await pickAttitude(trigger, copy.attitude.distrust);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));

    await waitFor(() => expect(trigger).toHaveTextContent(copy.attitude.like));
  });

  it("sends a book choice made after an earlier save resolved, not a stale one", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());
    const trigger = screen.getByRole("combobox", { name: copy.card.book });

    await pickAttitude(trigger, copy.attitude.distrust);
    await waitFor(() => expect(trigger).toHaveAttribute("aria-disabled", "true"));
    await act(async () =>
      releaseSave(
        makeCharacterDetails({
          appearances: [makeBookCharacterView({ attitude: "distrust" })],
          globalAttitude: "neutral",
        }),
      ),
    );
    await waitFor(() => expect(trigger).not.toHaveAttribute("aria-disabled"));
    answerPatchesWith(makeCharacterDetails());

    await pickAttitude(trigger, copy.attitude.hate);

    await waitFor(() => expect(sentPatches()).toHaveLength(2));
    expect(sentPatches().map(({ body }) => body)).toEqual([
      { attitude: "distrust" },
      { attitude: "hate" },
    ]);
  });

  it.each<{ globalAttitude: CharacterDetailsView["globalAttitude"] }>([
    { globalAttitude: "neutral" },
    { globalAttitude: null },
  ])(
    "keeps the general select focused but locked while a choice over $globalAttitude saves",
    async ({ globalAttitude }) => {
      const releaseSave = holdPatchResponse();
      showCard(makeCharacterDetails({ globalAttitude }));
      const trigger = screen.getByRole("combobox", { name: "Загальне ставлення" });

      await pickAttitude(trigger, copy.attitude.like);
      await waitFor(() => expect(trigger).toHaveAttribute("aria-disabled", "true"));

      await waitFor(() => expect(trigger).toHaveFocus());
      await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));
      await waitFor(() => expect(trigger).not.toHaveAttribute("aria-disabled"));
      expect(trigger).toHaveFocus();
    },
  );

  it("opens no options and takes no typed choice while the general save is in flight", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));
    const trigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.like);
    await waitFor(() => expect(trigger).toHaveAttribute("aria-disabled", "true"));
    await userEvent.click(trigger);
    await userEvent.keyboard("{ArrowDown}н");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent(copy.attitude.like);

    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));

    expect(sentPatches().map(({ body }) => body)).toEqual([{ globalAttitude: "like" }]);
  });

  it("blocks the clear of the general attitude while its save is in flight", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));
    const trigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.like);
    const clear = screen.getByRole("button", { name: copy.clear });
    await waitFor(() => expect(clear).toHaveAttribute("aria-disabled", "true"));
    act(() => clear.focus());
    await userEvent.keyboard("{Enter}");

    expect(trigger).toHaveTextContent(copy.attitude.like);

    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));

    expect(sentPatches().map(({ body }) => body)).toEqual([{ globalAttitude: "like" }]);
    await waitFor(() => expect(clear).not.toHaveAttribute("aria-disabled"));
  });

  it("focuses the general select after a clear and leaves the focus the user moves during the save", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());
    const trigger = screen.getByRole("combobox", { name: copy.card.global });
    const bookTrigger = screen.getByRole("combobox", { name: copy.card.book });

    await userEvent.click(screen.getByRole("button", { name: copy.clear }));
    await waitFor(() => expect(sentPatches()).toHaveLength(1));

    expect(trigger).toHaveFocus();

    act(() => bookTrigger.focus());
    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: null })));
    await waitFor(() => expect(trigger).not.toHaveAttribute("aria-disabled"));

    expect(bookTrigger).toHaveFocus();
  });

  it("locks only the book select while the attitude of the book saves", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());
    const trigger = screen.getByRole("combobox", { name: copy.card.book });
    const globalTrigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.distrust);
    await waitFor(() => expect(trigger).toHaveAttribute("aria-disabled", "true"));

    expect(globalTrigger).not.toHaveAttribute("aria-disabled");
    await userEvent.click(trigger);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await act(async () => releaseSave(makeCharacterDetails()));
    await waitFor(() => expect(trigger).not.toHaveAttribute("aria-disabled"));
    expect(sentPatches()).toEqual([
      { body: { attitude: "distrust" }, path: "/api/books/book-1/characters/char-1" },
    ]);
  });

  it("shows the saved general attitude again when its save fails", async () => {
    failPatches();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));
    const trigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.like);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));

    await waitFor(() => expect(trigger).toHaveTextContent(copy.attitude.neutral));
  });
});

describe("CharacterBookAttitudeCard", () => {
  it("says under the general attitude that it applies to every book without its own", () => {
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());

    expect(screen.getByRole("combobox", { name: copy.card.global })).toHaveAccessibleDescription(
      copy.card.globalHint,
    );
  });

  it("sends only the general attitude when it changes next to the book attitude", async () => {
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());

    await pickAttitude(
      screen.getByRole("combobox", { name: copy.card.global }),
      copy.attitude.like,
    );

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { globalAttitude: "like" }, path: "/api/characters/char-1" },
      ]),
    );
  });

  it("names the saved new general attitude as the one the book inherits", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());
    const globalTrigger = screen.getByRole("combobox", { name: copy.card.global });
    const bookTrigger = screen.getByRole("combobox", { name: copy.card.book });

    await pickAttitude(globalTrigger, copy.attitude.like);
    await waitFor(() => expect(globalTrigger).toHaveAttribute("aria-disabled", "true"));
    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));
    await waitFor(() => expect(globalTrigger).not.toHaveAttribute("aria-disabled"));

    expect(bookTrigger).toHaveTextContent(copy.card.inherit);
    expect(bookTrigger).toHaveAccessibleDescription(
      copy.card.inheritedCurrent.replace("{attitude}", copy.attitude.like),
    );
  });

  it.each<{
    change: string;
    makeChange: (globalTrigger: HTMLElement) => Promise<void>;
    savedGlobal: CharacterDetailsView["globalAttitude"];
  }>([
    {
      change: "changed",
      makeChange: (globalTrigger) => pickAttitude(globalTrigger, copy.attitude.hate),
      savedGlobal: "hate",
    },
    {
      change: "cleared",
      makeChange: () => userEvent.click(screen.getByRole("button", { name: copy.clear })),
      savedGlobal: null,
    },
  ])(
    "keeps the attitude of the book when the general one is $change",
    async ({ makeChange, savedGlobal }) => {
      const releaseSave = holdPatchResponse();
      showCard(
        makeCharacterDetails({ globalAttitude: "neutral" }),
        makeBookCharacterView({ attitude: "like" }),
      );
      const globalTrigger = screen.getByRole("combobox", { name: copy.card.global });
      const bookTrigger = screen.getByRole("combobox", { name: copy.card.book });

      await makeChange(globalTrigger);
      await waitFor(() => expect(globalTrigger).toHaveAttribute("aria-disabled", "true"));
      await act(async () =>
        releaseSave(
          makeCharacterDetails({
            appearances: [makeBookCharacterView({ attitude: "like" })],
            globalAttitude: savedGlobal,
          }),
        ),
      );
      await waitFor(() => expect(globalTrigger).not.toHaveAttribute("aria-disabled"));

      expect(sentPatches()).toEqual([
        { body: { globalAttitude: savedGlobal }, path: "/api/characters/char-1" },
      ]);
      expect(bookTrigger).toHaveTextContent(copy.attitude.like);
      expect(bookTrigger).toHaveAccessibleDescription(
        copy.card.overrideCurrent.replace("{attitude}", copy.attitude.like),
      );
    },
  );

  it.each<{ chosen: string; field: string; saved: string }>([
    { chosen: copy.attitude.like, field: copy.card.global, saved: copy.attitude.neutral },
    { chosen: copy.attitude.distrust, field: copy.card.book, saved: copy.attitude.hate },
  ])(
    "reports a failed save of «$field» and shows the saved attitude again",
    async ({ chosen, field, saved }) => {
      failPatches();
      showCard(
        makeCharacterDetails({ globalAttitude: "neutral" }),
        makeBookCharacterView({ attitude: "hate" }),
      );
      const trigger = screen.getByRole("combobox", { name: field });

      await pickAttitude(trigger, chosen);

      await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(copy.updateError));
      await waitFor(() => expect(trigger).toHaveTextContent(saved));
    },
  );
});
