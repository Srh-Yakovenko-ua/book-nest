import type { BookCharacterView, CharacterDetailsView } from "@app/shared";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookCharacterView, makeCharacterDetails } from "../model/characters.fixtures";
import { CharacterAttitudeCard } from "./character-attitude-card";

type SentPatch = {
  body: unknown;
  path: string;
};

const copy = {
  attitude: messages.characters.attitude,
  card: messages.characters.page.hub.attitude,
  clear: messages.common.clear,
} as const;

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
  renderWithProviders(<CharacterAttitudeCard appearance={appearance} character={character} />);
}

beforeEach(() => {
  answerPatchesWith(makeCharacterDetails());
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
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

  it("sends a null attitude of the book when it goes back to the general one", async () => {
    showCard(
      makeCharacterDetails({ globalAttitude: "neutral" }),
      makeBookCharacterView({ attitude: "like" }),
    );

    await userEvent.click(screen.getByRole("combobox", { name: copy.card.book }));
    await userEvent.click(await screen.findByRole("option", { name: "Як загалом: Нейтрально" }));

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { attitude: null }, path: "/api/books/book-1/characters/char-1" },
      ]),
    );
  });

  it.each<{ globalAttitude: CharacterDetailsView["globalAttitude"] }>([
    { globalAttitude: "neutral" },
    { globalAttitude: null },
  ])(
    "keeps the general select focused and enabled while a choice over $globalAttitude saves",
    async ({ globalAttitude }) => {
      const releaseSave = holdPatchResponse();
      showCard(makeCharacterDetails({ globalAttitude }));
      const trigger = screen.getByRole("combobox", { name: copy.card.global });

      await userEvent.click(trigger);
      await userEvent.click(await screen.findByRole("option", { name: copy.attitude.like }));
      await waitFor(() => expect(sentPatches()).toHaveLength(1));

      await waitFor(() => expect(trigger).toHaveFocus());
      expect(trigger).toBeEnabled();
      await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));
    },
  );

  it("shows a newer general choice at once and sends it only after the save in flight", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));
    const trigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.like);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));
    await pickAttitude(trigger, copy.attitude.distrust);

    expect(trigger).toHaveTextContent(copy.attitude.distrust);
    expect(sentPatches()).toHaveLength(1);

    answerPatchesWith(makeCharacterDetails({ globalAttitude: "distrust" }));
    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { globalAttitude: "like" }, path: "/api/characters/char-1" },
        { body: { globalAttitude: "distrust" }, path: "/api/characters/char-1" },
      ]),
    );
  });

  it("sends no second save when the general choice comes back to the value in flight", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));
    const trigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.like);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));
    await pickAttitude(trigger, copy.attitude.distrust);
    await pickAttitude(trigger, copy.attitude.like);

    answerPatchesWith(makeCharacterDetails({ globalAttitude: "distrust" }));
    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));
    await pickAttitude(trigger, copy.attitude.distrust);

    await waitFor(() =>
      expect(sentPatches().map(({ body }) => body)).toEqual([
        { globalAttitude: "like" },
        { globalAttitude: "distrust" },
      ]),
    );
  });

  it("sends the cleared general attitude right after the save in flight", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));
    const trigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.like);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));
    await userEvent.click(screen.getByRole("button", { name: copy.clear }));

    answerPatchesWith(makeCharacterDetails({ globalAttitude: null }));
    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));

    await waitFor(() =>
      expect(sentPatches().map(({ body }) => body)).toEqual([
        { globalAttitude: "like" },
        { globalAttitude: null },
      ]),
    );
  });

  it("focuses the general select on a clear during a save and leaves the focus the user moves after it", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());
    const trigger = screen.getByRole("combobox", { name: copy.card.global });
    const bookTrigger = screen.getByRole("combobox", { name: copy.card.book });

    await pickAttitude(trigger, copy.attitude.like);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));
    await userEvent.click(screen.getByRole("button", { name: copy.clear }));

    expect(trigger).toHaveFocus();

    act(() => bookTrigger.focus());
    answerPatchesWith(makeCharacterDetails({ globalAttitude: null }));
    await act(async () => releaseSave(makeCharacterDetails({ globalAttitude: "like" })));
    await waitFor(() => expect(sentPatches()).toHaveLength(2));

    expect(bookTrigger).toHaveFocus();
  });

  it("shows a newer book choice at once and sends it only after the save in flight", async () => {
    const releaseSave = holdPatchResponse();
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }), makeBookCharacterView());
    const trigger = screen.getByRole("combobox", { name: copy.card.book });

    await pickAttitude(trigger, copy.attitude.distrust);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));
    await pickAttitude(trigger, copy.attitude.like);

    expect(trigger).toHaveTextContent(copy.attitude.like);
    expect(sentPatches()).toHaveLength(1);

    answerPatchesWith(makeCharacterDetails());
    await act(async () => releaseSave(makeCharacterDetails()));

    await waitFor(() =>
      expect(sentPatches()).toEqual([
        { body: { attitude: "distrust" }, path: "/api/books/book-1/characters/char-1" },
        { body: { attitude: "like" }, path: "/api/books/book-1/characters/char-1" },
      ]),
    );
  });

  it("shows the saved general attitude again when its save fails", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: "boom" }), {
          headers: { "Content-Type": "application/json" },
          status: 500,
        }),
      ),
    );
    showCard(makeCharacterDetails({ globalAttitude: "neutral" }));
    const trigger = screen.getByRole("combobox", { name: copy.card.global });

    await pickAttitude(trigger, copy.attitude.like);
    await waitFor(() => expect(sentPatches()).toHaveLength(1));

    await waitFor(() => expect(trigger).toHaveTextContent(copy.attitude.neutral));
  });
});
