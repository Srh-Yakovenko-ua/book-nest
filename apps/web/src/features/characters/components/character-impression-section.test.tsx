import type { BookCharacterView } from "@app/shared";
import type { ReactNode } from "react";

import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CharacterRevealControl } from "../model/character-spoiler";

import { makeBookCharacterView, makeCharacterDetails } from "../model/characters.fixtures";
import { CharacterImpressionSection } from "./character-impression-section";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const toastMock = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() }));

vi.mock("sonner", () => ({ toast: toastMock }));

type SentPatch = {
  body: unknown;
  path: string;
};

const copy = messages.characters.page.hub.impressions;

const scene = {
  character: makeCharacterDetails(),
  clearedImpression: { personalImpression: null, personalImpressionIsSpoiler: false },
  patchPath: "/api/books/book-1/characters/char-1",
  revealLabel: messages.characters.spoiler.show.personalImpression,
  savedText: "Втомлений, але чесний до кінця.",
} as const;

const appearances = {
  empty: makeBookCharacterView(),
  filled: (isSpoiler: boolean) =>
    makeBookCharacterView({
      personalImpression: scene.savedText,
      personalImpressionIsSpoiler: isSpoiler,
    }),
  hidden: makeBookCharacterView({
    hiddenFields: ["personalImpression"],
    personalImpression: null,
    personalImpressionIsSpoiler: true,
  }),
};

const form = {
  spoiler: () => screen.getByRole("switch", { name: copy.form.spoiler }),
  submit: () => screen.getByRole("button", { name: copy.form.submitEdit }),
  text: () => screen.getByRole("textbox", { name: copy.form.label }),
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function answerPatches(respond: () => Promise<Response>) {
  fetchMock.mockImplementation((input, init) =>
    init?.method === "PATCH"
      ? respond()
      : Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${String(input)}`)),
  );
}

async function askToDelete() {
  await userEvent.click(screen.getByRole("button", { name: copy.menu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: copy.delete.menuItem }));
  return screen.findByRole("alertdialog", { name: copy.delete.title });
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

async function openEditForm() {
  await userEvent.click(await openImpressionMenu(copy.editMenuItem));
  await screen.findByRole("dialog", { name: copy.form.editTitle });
}

async function openImpressionMenu(itemName: string) {
  await userEvent.click(screen.getByRole("button", { name: copy.menu }));
  return screen.findByRole("menuitem", { name: new RegExp(`^${itemName}`, "u") });
}

function sentPatches(): SentPatch[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([input, init]) => {
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      return { body, path: new URL(String(input), "http://localhost").pathname };
    });
}

function showSection(appearance: BookCharacterView) {
  const reveal = makeReveal();
  const { queryClient } = renderWithProviders(
    <CharacterImpressionSection
      appearance={appearance}
      character={scene.character}
      fallbackFocusRef={createRef<HTMLElement>()}
      reveal={reveal}
    />,
  );
  return { queryClient, reveal };
}

beforeEach(() => {
  answerPatches(() => Promise.resolve(jsonResponse(makeCharacterDetails())));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterImpressionSection without an impression", () => {
  it("invites the reader to write an impression", () => {
    showSection(appearances.empty);

    expect(screen.getByRole("heading", { name: copy.title })).toBeInTheDocument();
    expect(screen.getByText(copy.emptyHint)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.add })).toBeInTheDocument();
  });

  it("opens the create form in place", async () => {
    showSection(appearances.empty);

    await userEvent.click(screen.getByRole("button", { name: copy.add }));

    expect(await screen.findByRole("dialog", { name: copy.form.createTitle })).toBeInTheDocument();
  });
});

describe("CharacterImpressionSection with an impression", () => {
  it("shows the impression under its caption with no edit button outside the menu", () => {
    showSection(appearances.filled(false));

    expect(screen.getByRole("heading", { name: copy.title })).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: copy.caption })).getByText(scene.savedText),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Редагувати/u })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.add })).not.toBeInTheDocument();
  });

  it("offers edit and then delete in the impression menu", async () => {
    showSection(appearances.filled(false));

    const editItem = await openImpressionMenu(copy.editMenuItem);

    expect(editItem).not.toHaveAttribute("aria-disabled");
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      copy.editMenuItem,
      copy.delete.menuItem,
    ]);
  });

  it.each([false, true])(
    "opens the edit form with the saved text and spoiler flag %s",
    async (isSpoiler) => {
      showSection(appearances.filled(isSpoiler));

      await openEditForm();

      expect(form.text()).toHaveValue(scene.savedText);
      expect(
        screen.getByRole("switch", { checked: isSpoiler, name: copy.form.spoiler }),
      ).toBeInTheDocument();
    },
  );

  it("enables Save changes only while the impression differs from the saved one", async () => {
    showSection(appearances.filled(false));
    await openEditForm();

    await userEvent.click(form.spoiler());
    await waitFor(() => expect(form.submit()).toBeEnabled());
    await userEvent.click(form.spoiler());

    await waitFor(() => expect(form.submit()).toBeDisabled());
  });

  it.each([
    {
      body: { personalImpression: scene.savedText, personalImpressionIsSpoiler: true },
      change: "only the spoiler flag",
      edit: () => userEvent.click(form.spoiler()),
    },
    {
      body: { personalImpression: "Насправді добрий.", personalImpressionIsSpoiler: false },
      change: "the text",
      edit: async () => {
        await userEvent.clear(form.text());
        await userEvent.type(form.text(), "  Насправді добрий.  ");
      },
    },
  ])("saves $change with exactly the impression fields", async ({ body, edit }) => {
    showSection(appearances.filled(false));
    await openEditForm();
    await edit();

    await userEvent.click(form.submit());

    await waitFor(() => expect(sentPatches()).toEqual([{ body, path: scene.patchPath }]));
  });

  it("confirms the saved changes and closes the form", async () => {
    showSection(appearances.filled(false));
    await openEditForm();
    await userEvent.click(form.spoiler());

    await userEvent.click(form.submit());

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(copy.toast.updated));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("CharacterImpressionSection deletion", () => {
  it("asks for confirmation before deleting", async () => {
    showSection(appearances.filled(false));

    const confirm = await askToDelete();

    expect(confirm).toHaveAccessibleDescription(copy.delete.description);
    expect(within(confirm).getByRole("button", { name: copy.delete.cancel })).toBeInTheDocument();
    expect(within(confirm).getByRole("button", { name: copy.delete.confirm })).toBeInTheDocument();
    expect(sentPatches()).toEqual([]);
  });

  it("clears exactly the impression fields once confirmed", async () => {
    showSection(appearances.filled(true));
    const confirm = await askToDelete();

    await userEvent.click(within(confirm).getByRole("button", { name: copy.delete.confirm }));

    await waitFor(() =>
      expect(sentPatches()).toEqual([{ body: scene.clearedImpression, path: scene.patchPath }]),
    );
  });

  it("confirms the deletion and conceals only the impression field", async () => {
    const { reveal } = showSection(appearances.filled(true));
    const confirm = await askToDelete();

    await userEvent.click(within(confirm).getByRole("button", { name: copy.delete.confirm }));

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(copy.toast.deleted));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(reveal.conceal.mock.calls).toEqual([["personalImpression"]]);
    expect(reveal.onReveal).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and explains a rejected delete inside it", async () => {
    answerPatches(() => Promise.resolve(jsonResponse({ message: "conflict" }, 409)));
    const { queryClient, reveal } = showSection(appearances.filled(false));
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const confirm = await askToDelete();

    await userEvent.click(within(confirm).getByRole("button", { name: copy.delete.confirm }));

    expect(await within(confirm).findByRole("alert")).toHaveTextContent(copy.toast.deleteError);
    expect(screen.getByRole("alertdialog", { name: copy.delete.title })).toBeInTheDocument();
    expect(screen.getByText(scene.savedText)).toBeInTheDocument();
    expect(reveal.conceal).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(toastMock.warning).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("closes, admits an unknown outcome and refreshes the character when the server fails", async () => {
    answerPatches(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    const { queryClient, reveal } = showSection(appearances.filled(false));
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const confirm = await askToDelete();

    await userEvent.click(within(confirm).getByRole("button", { name: copy.delete.confirm }));

    await waitFor(() =>
      expect(toastMock.warning).toHaveBeenCalledWith(
        messages.common.outcome.unknownTitle,
        expect.objectContaining({ description: messages.common.outcome.unknownDescription }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(invalidate).toHaveBeenCalled();
    expect(screen.queryByText(copy.toast.deleteError)).not.toBeInTheDocument();
    expect(screen.getByText(scene.savedText)).toBeInTheDocument();
    expect(reveal.conceal).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
  });
});

describe("CharacterImpressionSection with a hidden spoiler impression", () => {
  it("shows the spoiler notice with a reveal button instead of the empty state", () => {
    showSection(appearances.hidden);

    expect(screen.getByText(messages.characters.spoiler.hidden)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: scene.revealLabel })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.add })).not.toBeInTheDocument();
    expect(screen.queryByText(copy.emptyHint)).not.toBeInTheDocument();
  });

  it("asks to reveal only the impression field", async () => {
    const { reveal } = showSection(appearances.hidden);

    await userEvent.click(screen.getByRole("button", { name: scene.revealLabel }));

    expect(reveal.onReveal.mock.calls).toEqual([["personalImpression"]]);
  });

  it("asks before the editor shows the hidden impression", async () => {
    showSection(appearances.hidden);

    await userEvent.click(await openImpressionMenu(copy.editMenuItem));

    expect(
      await screen.findByRole("alertdialog", { name: messages.common.spoiler.editBoundary.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("M16 reads the impression of this book only after Confirm and keeps the card masked", async () => {
    fetchMock.mockImplementation((input, init) =>
      (init?.method ?? "GET") === "GET"
        ? Promise.resolve(
            jsonResponse(makeCharacterDetails({ appearances: [appearances.filled(true)] })),
          )
        : Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${String(input)}`)),
    );
    showSection(appearances.hidden);
    await userEvent.click(await openImpressionMenu(copy.editMenuItem));
    const boundary = await screen.findByRole("alertdialog", {
      name: messages.common.spoiler.editBoundary.title,
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.spoiler.editBoundary.confirm }),
    );

    expect(await screen.findByRole("dialog", { name: copy.form.editTitle })).toBeInTheDocument();
    await waitFor(() => expect(form.text()).toHaveValue(scene.savedText));
    const request = new URL(String(fetchMock.mock.calls[0]?.[0]), "http://localhost");
    expect(request.searchParams.getAll("revealFieldIds")).toEqual(["personalImpression"]);
    expect(request.searchParams.get("contextBookId")).toBe(appearances.hidden.bookId);
    expect(screen.getByText(messages.characters.spoiler.hidden)).toBeInTheDocument();
  });

  it("M16 sends nothing and returns focus to the impression menu when the reader cancels", async () => {
    showSection(appearances.hidden);
    await userEvent.click(await openImpressionMenu(copy.editMenuItem));
    const boundary = await screen.findByRole("alertdialog", {
      name: messages.common.spoiler.editBoundary.title,
    });

    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(screen.getByRole("button", { name: copy.menu })).toHaveFocus());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("deletes the hidden impression without revealing it", async () => {
    const { reveal } = showSection(appearances.hidden);
    const confirm = await askToDelete();

    expect(confirm).toHaveAccessibleDescription(copy.delete.description);
    await userEvent.click(within(confirm).getByRole("button", { name: copy.delete.confirm }));

    await waitFor(() =>
      expect(sentPatches()).toEqual([{ body: scene.clearedImpression, path: scene.patchPath }]),
    );
    expect(reveal.onReveal).not.toHaveBeenCalled();
  });
});
