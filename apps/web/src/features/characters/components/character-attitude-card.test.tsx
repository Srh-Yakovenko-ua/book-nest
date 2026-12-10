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
  fetchMock.mockImplementation((input, init) =>
    init?.method === "PATCH"
      ? Promise.resolve(
          new Response(JSON.stringify(makeCharacterDetails()), {
            headers: { "Content-Type": "application/json" },
            status: 200,
          }),
        )
      : Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${String(input)}`)),
  );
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
});
