import "@testing-library/jest-dom/vitest";

import type {
  CharacterRelationshipCustomTypeView,
  CharacterRelationshipDetailsView,
  CharacterRelationshipListItemView,
  CharacterRelationshipRoleSuggestionView,
  Nullable,
  RelationshipRuleFinding,
  UpdateCharacterRelationship,
} from "@app/shared";
import type { ReactNode } from "react";

import { UpdateCharacterRelationshipSchema } from "@app/shared";
import { createTranslator } from "next-intl";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipScope } from "../model/relationship-scope";

import {
  makeEditableBookState,
  makeEditableRelationship,
  makeMaskedRelationshipEdge,
  makeRelationshipEdge,
  makeRelationshipListItem,
  makeRelationshipPage,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipEditorDialog } from "./relationship-editor-dialog";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

type RoleChoice = { name: string; question: string };

type RuleRefusal = {
  code: "relationship_rule_conflict" | "relationship_rule_warning";
  findings: RelationshipRuleFinding[];
};

type TypeChoice = { option: string; search: string };

type WriteRequest = { body: unknown; method: string; path: string };

const copy = messages.relationships;
const editor = copy.editor;
const labels = editor.labels;
const rules = editor.rules;
const changeConfirm = editor.book.changeConfirm;
const removeDialog = copy.removeBookStateDialog;

const translateFinding = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.rules.finding",
});

const translatePairTitle = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.pairTitles",
});

const BOOK = RELATIONSHIP_FIXTURE.book;
const RELATIONSHIP_ID = RELATIONSHIP_FIXTURE.relationshipId;

const BOOK_SCOPE: Extract<RelationshipScope, { kind: "book" }> = {
  bookId: BOOK.id,
  kind: "book",
};

const CHARACTER_CONTEXT = {
  focusCharacter: {
    avatarUrl: null,
    gender: "male",
    id: RELATIONSHIP_FIXTURE.geralt.id,
    name: RELATIONSHIP_FIXTURE.geralt.name,
  },
  scope: {
    characterId: RELATIONSHIP_FIXTURE.geralt.id,
    contextBookId: null,
    kind: "character",
  },
} as const;

const DESCRIPTION_NAME = `${editor.state.description} ${editor.state.optional}`;

const EDIT_TYPES = {
  ancestry: { option: editor.type.catalogLabels.ancestor_of, search: copy.types.ancestor_of },
  guardianship: { option: editor.type.catalogLabels.guardian_of, search: copy.types.guardian_of },
  halfSiblings: {
    option: editor.type.catalogLabels.half_sibling_of,
    search: copy.types.half_sibling_of,
  },
} as const satisfies Record<string, TypeChoice>;

const ROLE_QUESTIONS = {
  ancestry: editor.role.types.ancestor_of.question,
  guardianship: editor.role.types.guardian_of.question,
} as const;

const SECOND_BOOK = RELATIONSHIP_FIXTURE.secondBook;

const PATHS = {
  bookState: `/api/character-relationships/${RELATIONSHIP_ID}/books/${BOOK.id}`,
  customTypes: "/api/character-relationship-custom-types",
  editable: `/api/character-relationships/${RELATIONSHIP_ID}/edit`,
  pair: "/api/character-relationships",
  relationship: `/api/character-relationships/${RELATIONSHIP_ID}`,
  roleSuggestions: "/api/character-relationship-role-suggestions",
} as const;

const ROLES = {
  exact: { id: "6f1c2d3e-4a5b-4c6d-8e7f-901a2b3c4d5e", label: "Наставник" },
  partial: { id: "7a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", label: "Старший наставник" },
  pupil: { id: "8b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e", label: "Учениця" },
} as const satisfies Record<string, CharacterRelationshipRoleSuggestionView>;

const ROLES_BY_LAST_USE = [ROLES.partial, ROLES.exact, ROLES.pupil];

const ROLE_FIELD_NAMES = {
  source: labels.source.replace("{name}", RELATIONSHIP_FIXTURE.geralt.name),
  target: labels.target.replace("{name}", RELATIONSHIP_FIXTURE.ciri.name),
};

const CUSTOM_TYPES = {
  exact: {
    directionality: "symmetric",
    id: "9c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f",
    name: "Побратими",
  },
  named: {
    directionality: "symmetric",
    id: "0d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a",
    name: "Названі побратими",
  },
} as const satisfies Record<string, CharacterRelationshipCustomTypeView>;

const STORED_STATE = makeEditableBookState({
  introducedAudioSeconds: 3930,
  introducedChapter: "Розділ 3",
  isTypeSpoiler: true,
});

const SECOND_BOOK_STATE = makeEditableBookState({
  bookId: SECOND_BOOK.id,
  description: "Цірі тренується з відьмаками в Каер Морені.",
  id: "state-2",
});

const NEW_DESCRIPTION = "Ґеральт знаходить Цірі в Брокілоні.";

const PAIR_RELATIONSHIP_IDS = {
  hidden: "rel-hidden",
  siblings: "rel-siblings",
} as const;

const SIBLINGS_ITEM = makeRelationshipListItem({
  relationship: makeRelationshipEdge({
    directionality: "symmetric",
    id: PAIR_RELATIONSHIP_IDS.siblings,
    type: "sibling_of",
  }),
});

const SIBLINGS_PAIR_TITLE = translatePairTitle("sibling_of", { first: "other", second: "other" });

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let duplicatePatches: number;
let failingPatches: number;
let failingSuggestions: number;
let failingUpserts: number;
let failingUpsertStatus: number;
let pairItems: CharacterRelationshipListItemView[];
let ruleRefusals: RuleRefusal[];
let savedCustomTypes: CharacterRelationshipCustomTypeView[];
let stored: CharacterRelationshipDetailsView;

function applyUpdate({
  current,
  update,
}: {
  current: CharacterRelationshipDetailsView;
  update: UpdateCharacterRelationship;
}): CharacterRelationshipDetailsView {
  const isSwapped =
    update.sourceCharacterId !== undefined &&
    update.sourceCharacterId !== current.sourceCharacterId;
  const ordered = isSwapped
    ? {
        ...current,
        sourceCharacterId: current.targetCharacterId,
        sourceCharacterName: current.targetCharacterName,
        sourceLabel: current.targetLabel,
        targetCharacterId: current.sourceCharacterId,
        targetCharacterName: current.sourceCharacterName,
        targetLabel: current.sourceLabel,
      }
    : current;
  return {
    ...ordered,
    category: update.category ?? current.category,
    customType: update.customType === undefined ? current.customType : update.customType,
    isCanonical: update.isCanonical ?? current.isCanonical,
    sourceLabel: update.sourceLabel === undefined ? ordered.sourceLabel : update.sourceLabel,
    targetLabel: update.targetLabel === undefined ? ordered.targetLabel : update.targetLabel,
    type: update.type ?? current.type,
  };
}

function beginningField(name: string): HTMLElement {
  return within(screen.getByRole("group", { name: editor.positions.introducedHeading })).getByRole(
    "textbox",
    { name },
  );
}

function bookField(): HTMLElement {
  return screen.getByRole("combobox", { name: editor.book.label });
}

function canonicalSwitch(): HTMLElement {
  return screen.getByRole("switch", { name: editor.type.canonical });
}

async function chooseBook(title: string) {
  await userEvent.click(await screen.findByRole("combobox", { name: editor.book.label }));
  await userEvent.click(await screen.findByRole("option", { name: title }));
}

async function chooseType({ option, search }: TypeChoice) {
  await userEvent.click(await screen.findByRole("combobox", { name: editor.type.label }));
  await userEvent.type(screen.getByPlaceholderText(editor.type.search), search);
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

function customTypePage() {
  return {
    items: savedCustomTypes,
    page: 1,
    pagesCount: savedCustomTypes.length === 0 ? 0 : 1,
    pageSize: 20,
    totalCount: savedCustomTypes.length,
  };
}

function descriptionField(): HTMLElement {
  return screen.getByRole("textbox", { name: DESCRIPTION_NAME });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

async function openEditorWithLostPatchAnswer() {
  failingPatches = 1;
  const view = renderEditor();
  await rewriteDescription();
  await openSection(editor.advanced.section);
  await userEvent.click(canonicalSwitch());
  return view;
}

async function openSection(title: string) {
  await userEvent.click(await screen.findByRole("button", { name: title }));
}

function othersSummary(count: number): string {
  return editor.others.summary.replace("{count}", String(count));
}

function readBody(init: RequestInit | undefined): unknown {
  const body: unknown = init?.body === undefined ? undefined : JSON.parse(String(init.body));
  return body;
}

function renderCharacterEditor() {
  const onClose = vi.fn<() => void>();
  renderWithProviders(
    <RelationshipEditorDialog
      bookOptions={[BOOK, SECOND_BOOK]}
      focusCharacter={CHARACTER_CONTEXT.focusCharacter}
      onClose={onClose}
      open
      scope={CHARACTER_CONTEXT.scope}
      target={{ mode: "edit", relationshipId: RELATIONSHIP_ID }}
    />,
  );
  return { onClose };
}

function renderEditor() {
  const onClose = vi.fn<() => void>();
  const { queryClient, unmount } = renderWithProviders(
    <RelationshipEditorDialog
      bookOptions={[BOOK]}
      onClose={onClose}
      open
      scope={BOOK_SCOPE}
      target={{ mode: "edit", relationshipId: RELATIONSHIP_ID }}
    />,
  );
  return { onClose, queryClient, unmount };
}

function requestsTo(pathname: string): URL[] {
  return fetchMock.mock.calls.flatMap(([input]) => {
    const url = new URL(String(input), "http://localhost");
    return url.pathname === pathname ? [url] : [];
  });
}

async function rewriteDescription() {
  await openSection(editor.state.section);
  const field = await screen.findByRole("textbox", { name: DESCRIPTION_NAME });
  await userEvent.clear(field);
  await userEvent.type(field, NEW_DESCRIPTION);
}

function roleField(side: keyof typeof ROLE_FIELD_NAMES): HTMLElement {
  return screen.getByRole("combobox", { name: ROLE_FIELD_NAMES[side] });
}

function roleOption({ name, question }: RoleChoice): HTMLElement {
  return within(screen.getByRole("radiogroup", { name: question })).getByRole("radio", { name });
}

function rolePage(request: URL) {
  const term = request.searchParams.get("q")?.toLowerCase();
  const items =
    term === undefined
      ? ROLES_BY_LAST_USE
      : ROLES_BY_LAST_USE.filter((role) => role.label.toLowerCase().includes(term));
  return {
    items,
    page: 1,
    pagesCount: Math.ceil(items.length / 20),
    pageSize: 20,
    totalCount: items.length,
  };
}

function roleSearchTerms(): string[] {
  return requestsTo(PATHS.roleSuggestions).flatMap((request) => {
    const term = request.searchParams.get("q");
    return term === null ? [] : [term];
  });
}

function saveButton(): HTMLElement {
  return screen.getByRole("button", { name: messages.common.form.save });
}

async function saveCanonicalAndDescriptionWithFailingBookState() {
  failingUpserts = 1;
  renderEditor();
  await rewriteDescription();
  await openSection(editor.advanced.section);
  await userEvent.click(canonicalSwitch());
  await userEvent.click(saveButton());
  await waitFor(() => expect(writeMethods()).toEqual(["PATCH", "PUT"]));
  await waitFor(() => expect(saveButton()).toBeEnabled());
}

function sectionTrigger(title: string): HTMLElement {
  return screen.getByRole("button", { name: title });
}

function serveSuggestions(page: unknown): Promise<Response> {
  if (failingSuggestions > 0) {
    failingSuggestions -= 1;
    return Promise.resolve(jsonResponse({ message: "Internal server error" }, 500));
  }
  return Promise.resolve(jsonResponse(page));
}

function storeCanonicalChange() {
  stored = { ...stored, isCanonical: !stored.isCanonical };
}

function suggestedRoles(): Nullable<string>[] {
  return within(screen.getByRole("listbox", { name: labels.suggestions.list }))
    .getAllByRole("option")
    .map((option) => option.textContent);
}

function typedRoleLabel(role: string): string {
  return labels.suggestions.useTyped.replace("{role}", role);
}

function writeMethods(): string[] {
  return writeRequests().map((request) => request.method);
}

function writeRequests(): WriteRequest[] {
  return fetchMock.mock.calls.flatMap(([input, init]) => {
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET") return [];
    const { pathname } = new URL(String(input), "http://localhost");
    return [{ body: readBody(init), method, path: pathname }];
  });
}

beforeEach(() => {
  duplicatePatches = 0;
  failingPatches = 0;
  failingSuggestions = 0;
  failingUpserts = 0;
  failingUpsertStatus = 422;
  pairItems = [makeRelationshipListItem()];
  ruleRefusals = [];
  savedCustomTypes = [];
  stored = makeEditableRelationship({ bookStates: [STORED_STATE] });

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET" && pathname === PATHS.editable) {
      return Promise.resolve(jsonResponse(stored));
    }
    if (method === "GET" && pathname === PATHS.roleSuggestions) {
      return serveSuggestions(rolePage(new URL(String(input), "http://localhost")));
    }
    if (method === "GET" && pathname === PATHS.customTypes) {
      return serveSuggestions(customTypePage());
    }
    if (method === "GET" && pathname === PATHS.pair) {
      return Promise.resolve(jsonResponse(makeRelationshipPage(pairItems)));
    }
    if (method === "PATCH" && pathname === PATHS.relationship) {
      const refusal = ruleRefusals.shift();
      if (refusal !== undefined) {
        return Promise.resolve(
          jsonResponse(
            {
              code: refusal.code,
              details: { findings: refusal.findings },
              message: "The relationship rules refused this save",
            },
            409,
          ),
        );
      }
      if (duplicatePatches > 0) {
        duplicatePatches -= 1;
        return Promise.resolve(
          jsonResponse({ code: "relationship_duplicate", message: "Already exists" }, 409),
        );
      }
      if (failingPatches > 0) {
        failingPatches -= 1;
        return Promise.resolve(jsonResponse({ message: "Internal server error" }, 500));
      }
      stored = applyUpdate({
        current: stored,
        update: UpdateCharacterRelationshipSchema.parse(readBody(init)),
      });
      return Promise.resolve(jsonResponse(stored));
    }
    if (method === "PUT" && pathname === PATHS.bookState) {
      if (failingUpserts > 0) {
        failingUpserts -= 1;
        return Promise.resolve(jsonResponse({ message: "Save failed" }, failingUpsertStatus));
      }
      return Promise.resolve(jsonResponse(stored));
    }
    if (method === "DELETE" && pathname === PATHS.bookState) {
      stored = {
        ...stored,
        bookStates: stored.bookStates.filter((state) => state.bookId !== BOOK.id),
      };
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.reject(new Error(`unexpected ${method} ${pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipEditorDialog edit: fields", () => {
  it("shows who is connected with no control to replace them or the directionality", async () => {
    stored = makeEditableRelationship({
      category: "custom",
      customType: "побратими",
      directionality: "directed",
      type: "custom",
    });
    renderEditor();

    expect(await screen.findByRole("combobox", { name: editor.type.customLabel })).toHaveValue(
      "побратими",
    );
    expect(screen.getAllByText(RELATIONSHIP_FIXTURE.geralt.name)).not.toHaveLength(0);
    expect(screen.getAllByText(RELATIONSHIP_FIXTURE.ciri.name)).not.toHaveLength(0);
    expect(screen.getByText(editor.participants.locked)).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: editor.participants.source }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: editor.participants.target }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.participants.swap }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: editor.type.directionality }),
    ).not.toBeInTheDocument();
  });

  it("R33 offers nothing to save until something changed", async () => {
    renderEditor();

    await screen.findByRole("combobox", { name: editor.type.label });

    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveAccessibleDescription(messages.common.form.noChanges);
  });

  it("R43 R04 keeps the stored canonical flag behind the closed advanced settings and offers no direction for a catalog type", async () => {
    stored = makeEditableRelationship({ bookStates: [STORED_STATE], isCanonical: true });
    renderEditor();

    expect(
      await screen.findByRole("button", { name: editor.advanced.section }),
    ).toHaveAccessibleDescription(editor.advanced.summaryCanonical);
    expect(screen.queryByRole("switch", { name: editor.type.canonical })).not.toBeInTheDocument();

    await openSection(editor.advanced.section);

    expect(canonicalSwitch()).toBeChecked();
    expect(
      screen.queryByRole("radiogroup", { name: editor.type.directionality }),
    ).not.toBeInTheDocument();
  });

  it("R43 opens with the stored canonical flag and both stored roles in their own controls", async () => {
    stored = makeEditableRelationship({
      bookStates: [STORED_STATE],
      isCanonical: true,
      sourceLabel: ROLES.exact.label,
      targetLabel: ROLES.pupil.label,
    });
    renderEditor();
    await openSection(editor.advanced.section);

    expect(roleField("source")).toHaveValue(ROLES.exact.label);
    expect(roleField("target")).toHaveValue(ROLES.pupil.label);
    expect(canonicalSwitch()).toBeChecked();
    expect(saveButton()).toBeDisabled();
  });

  it("T3 R08 counts the other relationships of the pair without the one being edited", async () => {
    pairItems = [makeRelationshipListItem(), SIBLINGS_ITEM];
    renderEditor();

    expect(await screen.findByRole("heading", { name: othersSummary(1) })).toBeInTheDocument();
  });

  it("T3 R08 shows no other relationships when the pair holds only the one being edited", async () => {
    const { queryClient } = renderEditor();

    await waitFor(() => expect(requestsTo(PATHS.pair)).toHaveLength(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    expect(screen.queryByRole("heading", { name: othersSummary(1) })).not.toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog edit: saving", () => {
  it("R33 sends only the book PUT, keeping the stored details, for a book-only change", async () => {
    const { onClose } = renderEditor();

    await rewriteDescription();
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: {
          description: NEW_DESCRIPTION,
          endedAudioSeconds: null,
          endedChapter: null,
          endedPage: null,
          hideRelationshipAsSpoiler: false,
          introducedAudioSeconds: 3930,
          introducedChapter: "Розділ 3",
          introducedPage: null,
          isDescriptionSpoiler: false,
          isTypeSpoiler: true,
          status: "active",
        },
        method: "PUT",
        path: PATHS.bookState,
      },
    ]);
  });

  it("R33 sends only the PATCH when only the relationship itself changed", async () => {
    const { onClose } = renderEditor();

    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: { confirmWarnings: false, isCanonical: true },
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
  });

  it("R33 sends the PATCH and then the book PUT, once each, when both the relationship and its book details changed", async () => {
    const { onClose } = renderEditor();

    await rewriteDescription();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: { confirmWarnings: false, isCanonical: true },
        method: "PATCH",
        path: PATHS.relationship,
      },
      {
        body: expect.objectContaining({ description: NEW_DESCRIPTION, isTypeSpoiler: true }),
        method: "PUT",
        path: PATHS.bookState,
      },
    ]);
  });

  describe("when the session ends between the two saves", () => {
    let generation: number;

    beforeEach(() => {
      generation = 0;
      registerAuthBridge({
        getAccessToken: () => null,
        getGeneration: () => generation,
        getUserId: () => null,
        refresh: () => Promise.reject(new Error("no refresh")),
      });
    });

    afterEach(() => {
      registerAuthBridge({
        getAccessToken: () => null,
        getGeneration: () => 0,
        getUserId: () => null,
        refresh: () => Promise.reject(new Error("no refresh")),
      });
    });

    it.each([
      { endsAfterSaves: 1, sent: ["PATCH"] },
      { endsAfterSaves: 2, sent: ["PATCH", "PUT"] },
    ])(
      "stops after $sent without a message or leaving the editor",
      async ({ endsAfterSaves, sent }) => {
        const { onClose, queryClient } = renderEditor();
        await rewriteDescription();
        await openSection(editor.advanced.section);
        await userEvent.click(canonicalSwitch());
        let confirmedSaves = 0;
        queryClient.getMutationCache().subscribe((event) => {
          if (event.type !== "updated" || event.action.type !== "success") return;
          confirmedSaves += 1;
          if (confirmedSaves === endsAfterSaves) generation += 1;
        });

        await userEvent.click(saveButton());
        await waitFor(() => expect(confirmedSaves).toBe(endsAfterSaves));
        await waitFor(() => expect(saveButton()).toBeEnabled());

        expect(writeMethods()).toEqual(sent);
        expect(onClose).not.toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
        expect(toast.error).not.toHaveBeenCalled();
      },
    );
  });

  it("T13 E09 sends no book PUT and claims neither success nor failure when the PATCH outcome is unknown", async () => {
    failingPatches = 1;
    renderEditor();
    await rewriteDescription();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());

    await userEvent.click(saveButton());
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.outcome.check }),
    );
    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();

    expect(saveButton()).toBeDisabled();
    expect(writeMethods()).toEqual(["PATCH"]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByText(editor.partialSave.title)).not.toBeInTheDocument();
  });

  it("closes after an unknown PATCH result once the stored relationship matches the edit", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());
    failingPatches = 1;
    stored = { ...stored, isCanonical: !stored.isCanonical };

    await userEvent.click(saveButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(toast.success).toHaveBeenCalledWith(copy.toast.updated);
    expect(writeMethods()).toEqual(["PATCH"]);
  });

  it("keeps the unsent book details for a retry when a lost PATCH answer turns out to be saved", async () => {
    const { onClose } = await openEditorWithLostPatchAnswer();
    storeCanonicalChange();

    await userEvent.click(saveButton());

    expect(await screen.findByText(editor.partialSave.title)).toBeInTheDocument();
    expect(descriptionField()).toHaveValue(NEW_DESCRIPTION);
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(writeMethods()).toEqual(["PATCH"]);
    await waitFor(() => expect(saveButton()).toBeEnabled());

    await userEvent.click(screen.getByRole("button", { name: editor.partialSave.retry }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(toast.success).toHaveBeenCalledExactlyOnceWith(copy.toast.updated);
    expect(writeMethods()).toEqual(["PATCH", "PUT"]);
    expect(writeRequests().at(-1)?.body).toEqual(
      expect.objectContaining({ description: NEW_DESCRIPTION }),
    );
  });

  it("sends the later description once a repeated check confirms the lost PATCH", async () => {
    const laterText = " Згодом.";
    const { onClose } = await openEditorWithLostPatchAnswer();
    await userEvent.click(saveButton());
    const check = await screen.findByRole("button", { name: messages.common.outcome.check });

    await userEvent.type(descriptionField(), laterText);
    storeCanonicalChange();
    await userEvent.click(check);

    expect(await screen.findByText(editor.partialSave.title)).toBeInTheDocument();
    expect(descriptionField()).toHaveValue(`${NEW_DESCRIPTION}${laterText}`);
    expect(toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(saveButton()).toBeEnabled());

    await userEvent.click(screen.getByRole("button", { name: editor.partialSave.retry }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(writeMethods()).toEqual(["PATCH", "PUT"]);
    expect(writeRequests().at(-1)?.body).toEqual(
      expect.objectContaining({ description: `${NEW_DESCRIPTION}${laterText}` }),
    );
  });

  it("offers no further write when the book PUT after a recovered PATCH has no answer either", async () => {
    const { onClose } = await openEditorWithLostPatchAnswer();
    storeCanonicalChange();
    await userEvent.click(saveButton());
    await screen.findByText(editor.partialSave.title);
    await waitFor(() => expect(saveButton()).toBeEnabled());
    failingUpserts = 1;
    failingUpsertStatus = 500;

    await userEvent.click(screen.getByRole("button", { name: editor.partialSave.retry }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: editor.partialSave.retry }),
    ).not.toBeInTheDocument();

    const readsBeforeCheck = requestsTo(PATHS.editable).length;
    await userEvent.click(screen.getByRole("button", { name: messages.common.outcome.check }));
    await waitFor(() =>
      expect(requestsTo(PATHS.editable).length).toBeGreaterThan(readsBeforeCheck),
    );

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(writeMethods()).toEqual(["PATCH", "PUT"]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("warns about the partial save when the editor is gone before the lost PATCH is confirmed", async () => {
    const respond = fetchMock.getMockImplementation();
    let losePatchAnswer: () => void = () => undefined;
    const patchAnswer = new Promise<void>((resolve) => {
      losePatchAnswer = resolve;
    });
    fetchMock.mockImplementation(async (input, init) => {
      if (init?.method === "PATCH") await patchAnswer;
      if (respond === undefined) throw new Error("no route");
      return respond(input, init);
    });
    const { unmount } = await openEditorWithLostPatchAnswer();
    storeCanonicalChange();
    await userEvent.click(saveButton());
    await waitFor(() => expect(writeMethods()).toEqual(["PATCH"]));

    unmount();
    losePatchAnswer();

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledExactlyOnceWith(editor.partialSave.title),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(writeMethods()).toEqual(["PATCH"]);
  });

  it("lets the edit be taken back after a lost answer turns out to be saved", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());
    failingPatches = 1;
    await userEvent.click(saveButton());
    const check = await screen.findByRole("button", { name: messages.common.outcome.check });

    await userEvent.click(canonicalSwitch());
    stored = { ...stored, isCanonical: !stored.isCanonical };
    await userEvent.click(check);

    expect(await screen.findByText(messages.common.form.laterInput)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(saveButton()).toBeEnabled();

    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(writeMethods()).toEqual(["PATCH", "PATCH"]);
  });

  it("keeps the editor open and its fields locked while a save is pending", async () => {
    const respond = fetchMock.getMockImplementation();
    let finishSave: () => void = () => undefined;
    const pendingSave = new Promise<void>((resolve) => {
      finishSave = resolve;
    });
    fetchMock.mockImplementation(async (input, init) => {
      if (init?.method === "PATCH") await pendingSave;
      if (respond === undefined) throw new Error("no route");
      return respond(input, init);
    });
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());
    await userEvent.click(saveButton());
    await waitFor(() => expect(canonicalSwitch()).toBeDisabled());

    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("button", { name: messages.common.close })).toBeDisabled();
    expect(screen.getByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    finishSave();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("T14 keeps the edits and shows a partial save, not success, when the book PUT fails", async () => {
    await saveCanonicalAndDescriptionWithFailingBookState();

    expect(descriptionField()).toHaveValue(NEW_DESCRIPTION);
    expect(canonicalSwitch()).toBeChecked();
    expect(screen.getByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    expect(screen.getByText(editor.partialSave.title)).toBeInTheDocument();
    expect(screen.getByText(editor.partialSave.description)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("offers no retry of the book PUT while its result is unknown", async () => {
    failingUpserts = 1;
    failingUpsertStatus = 500;
    renderEditor();
    await rewriteDescription();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());

    await userEvent.click(saveButton());
    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();

    expect(saveButton()).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: editor.partialSave.retry }),
    ).not.toBeInTheDocument();
    expect(descriptionField()).toHaveValue(NEW_DESCRIPTION);
    expect(writeMethods()).toEqual(["PATCH", "PUT"]);
  });

  it("T14 retries only the book PUT once the PATCH has already gone through", async () => {
    await saveCanonicalAndDescriptionWithFailingBookState();

    await userEvent.click(saveButton());
    await waitFor(() => expect(writeMethods()).toEqual(["PATCH", "PUT", "PUT"]));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(copy.toast.updated));

    expect(writeMethods()).toEqual(["PATCH", "PUT", "PUT"]);
    expect(writeRequests().at(-1)).toEqual(
      expect.objectContaining({
        body: expect.objectContaining({ description: NEW_DESCRIPTION }),
        path: PATHS.bookState,
      }),
    );
  });

  it("T14 retries the book details from the partial-save notice and then confirms the save", async () => {
    await saveCanonicalAndDescriptionWithFailingBookState();

    await userEvent.click(screen.getByRole("button", { name: editor.partialSave.retry }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(copy.toast.updated));

    expect(writeMethods()).toEqual(["PATCH", "PUT", "PUT"]);
  });

  it("T14 sends the PATCH again on retry only for an edge field changed after the partial save", async () => {
    await saveCanonicalAndDescriptionWithFailingBookState();

    await userEvent.click(canonicalSwitch());
    await userEvent.click(saveButton());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(copy.toast.updated));

    expect(writeRequests().slice(2)).toEqual([
      {
        body: { confirmWarnings: false, isCanonical: false },
        method: "PATCH",
        path: PATHS.relationship,
      },
      expect.objectContaining({ method: "PUT", path: PATHS.bookState }),
    ]);
  });

  it("T4 R10 sends nothing and reports no success when Enter submits an untouched form", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.positions.section);

    await userEvent.click(beginningField(editor.positions.chapter));
    await userEvent.keyboard("{Enter}");

    expect(saveButton()).toBeDisabled();
    expect(writeRequests()).toEqual([]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("T4 R05 R10 reopens the closed positions and focuses an invalid audio time instead of saving", async () => {
    renderEditor();
    await openSection(editor.positions.section);

    await userEvent.clear(beginningField(editor.positions.audio));
    await userEvent.type(beginningField(editor.positions.audio), "abc");
    await userEvent.click(sectionTrigger(editor.positions.section));
    expect(sectionTrigger(editor.positions.section)).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(saveButton());

    await waitFor(() => expect(beginningField(editor.positions.audio)).toHaveFocus());
    expect(sectionTrigger(editor.positions.section)).toHaveAttribute("aria-expanded", "true");
    expect(beginningField(editor.positions.audio)).toHaveAccessibleDescription(
      editor.errors.audioInvalid,
    );
    expect(writeRequests()).toEqual([]);
  });
});

describe("RelationshipEditorDialog edit: book details", () => {
  it("T2 R05 starts with the three book accordions closed and sums up the stored details in their headers", async () => {
    renderEditor();
    const storedStateSummary = `${copy.statuses.active} · ${editor.state.summaryHasDescription}`;

    expect(
      await screen.findByRole("button", { name: editor.state.section }),
    ).toHaveAccessibleDescription(storedStateSummary);
    expect(sectionTrigger(editor.state.section)).toHaveAttribute("aria-expanded", "false");
    expect(sectionTrigger(editor.positions.section)).toHaveAttribute("aria-expanded", "false");
    expect(sectionTrigger(editor.spoilers.section)).toHaveAttribute("aria-expanded", "false");
    expect(sectionTrigger(editor.spoilers.section)).toHaveAccessibleDescription(
      editor.spoilers.summaryType,
    );
    expect(screen.queryByRole("textbox", { name: DESCRIPTION_NAME })).not.toBeInTheDocument();
  });

  it("T2 R05 keeps a typed description through closing and reopening «Стан і опис» and saves it", async () => {
    const { onClose } = renderEditor();

    await rewriteDescription();
    await userEvent.click(sectionTrigger(editor.state.section));
    expect(sectionTrigger(editor.state.section)).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(sectionTrigger(editor.state.section));

    expect(descriptionField()).toHaveValue(NEW_DESCRIPTION);

    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: expect.objectContaining({ description: NEW_DESCRIPTION }),
        method: "PUT",
        path: PATHS.bookState,
      },
    ]);
  });

  it("T2 R06 asks before leaving changed details of the book and keeps the book, the details and the focus on cancel", async () => {
    stored = makeEditableRelationship({ bookStates: [STORED_STATE, SECOND_BOOK_STATE] });
    renderCharacterEditor();

    await rewriteDescription();
    await chooseBook(SECOND_BOOK.title);
    const prompt = await screen.findByRole("alertdialog", { name: changeConfirm.title });

    expect(prompt).toHaveAccessibleDescription(changeConfirm.description);

    await userEvent.click(within(prompt).getByRole("button", { name: changeConfirm.cancel }));

    await waitFor(() => expect(bookField()).toHaveFocus());
    expect(bookField()).toHaveTextContent(BOOK.title);
    expect(descriptionField()).toHaveValue(NEW_DESCRIPTION);
  });

  it("T2 R06 loads the stored details of the chosen book on confirm and keeps the general change", async () => {
    stored = makeEditableRelationship({ bookStates: [STORED_STATE, SECOND_BOOK_STATE] });
    renderCharacterEditor();

    await rewriteDescription();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());
    await chooseBook(SECOND_BOOK.title);
    const prompt = await screen.findByRole("alertdialog", { name: changeConfirm.title });
    await userEvent.click(within(prompt).getByRole("button", { name: changeConfirm.confirm }));

    await waitFor(() => expect(bookField()).toHaveTextContent(SECOND_BOOK.title));
    expect(sectionTrigger(editor.state.section)).toHaveAttribute("aria-expanded", "false");
    await openSection(editor.state.section);

    expect(descriptionField()).toHaveValue(SECOND_BOOK_STATE.description);
    expect(canonicalSwitch()).toBeChecked();
  });

  it("T2 R07 removes the stored details, returns the focus to a shown control and saves the general change with no book PUT", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());

    await userEvent.click(screen.getByRole("button", { name: editor.book.remove }));
    const prompt = await screen.findByRole("alertdialog", { name: removeDialog.confirmTitle });
    expect(prompt).toHaveTextContent(`«${BOOK.title}»`);
    await userEvent.click(within(prompt).getByRole("button", { name: removeDialog.confirmAction }));

    await waitFor(() => expect(sectionTrigger(editor.state.section)).toHaveFocus());
    expect(screen.queryByRole("button", { name: editor.book.remove })).not.toBeInTheDocument();
    expect(screen.getByText(editor.book.noState)).toBeInTheDocument();

    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeMethods()).toEqual(["DELETE", "PATCH"]);
    expect(writeRequests().at(-1)).toEqual({
      body: { confirmWarnings: false, isCanonical: true },
      method: "PATCH",
      path: PATHS.relationship,
    });
  });
});

describe("RelationshipEditorDialog edit: spoiler protection", () => {
  it("W69 W70 W72 W74 lists the whole, type and description switches in that order", async () => {
    renderEditor();

    await openSection(editor.spoilers.section);

    const whole = screen.getByRole("switch", { name: editor.spoilers.relationship });
    const type = screen.getByRole("switch", { name: editor.spoilers.hideType });
    const description = screen.getByRole("switch", { name: editor.spoilers.hideDescription });
    expect(whole.compareDocumentPosition(type)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(type.compareDocumentPosition(description)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(whole).toHaveAccessibleDescription(editor.spoilers.hideRelationshipHint);
    expect(type).toHaveAccessibleDescription(editor.spoilers.hideTypeHint);
    expect(description).toHaveAccessibleDescription(editor.spoilers.hideDescriptionHint);
  });

  it("W70 disables the type and description switches while keeping their values", async () => {
    renderEditor();
    await openSection(editor.spoilers.section);

    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.relationship }));

    expect(screen.getByRole("switch", { name: editor.spoilers.hideType })).toBeDisabled();
    expect(screen.getByRole("switch", { name: editor.spoilers.hideType })).toBeChecked();
    expect(screen.getByRole("switch", { name: editor.spoilers.hideDescription })).toBeDisabled();
    expect(screen.getByRole("switch", { name: editor.spoilers.hideDescription })).not.toBeChecked();
  });

  it("W70 gives the type and description switches back unchanged when it is turned off", async () => {
    renderEditor();
    await openSection(editor.spoilers.section);
    const whole = screen.getByRole("switch", { name: editor.spoilers.relationship });

    await userEvent.click(whole);
    await userEvent.click(whole);

    expect(screen.getByRole("switch", { name: editor.spoilers.hideType })).toBeEnabled();
    expect(screen.getByRole("switch", { name: editor.spoilers.hideType })).toBeChecked();
    expect(screen.getByRole("switch", { name: editor.spoilers.hideDescription })).toBeEnabled();
    expect(screen.getByRole("switch", { name: editor.spoilers.hideDescription })).not.toBeChecked();
  });

  it("W70 saves the whole flag with the type and description flags it kept", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.spoilers.section);

    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.relationship }));
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: expect.objectContaining({
          hideRelationshipAsSpoiler: true,
          isDescriptionSpoiler: false,
          isTypeSpoiler: true,
        }),
        method: "PUT",
        path: PATHS.bookState,
      },
    ]);
  });

  it("W76 says a plot relationship needs a book state when the relationship has no book", async () => {
    stored = makeEditableRelationship({ bookStates: [] });
    renderCharacterEditor();

    expect(await screen.findByText(editor.spoilers.bookless)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: editor.spoilers.section })).not.toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog edit: type", () => {
  it("T1 R03 opens a stored inverse member clean, with its group shown and its own side chosen", async () => {
    stored = makeEditableRelationship({ bookStates: [STORED_STATE], type: "ward_of" });
    renderEditor();

    expect(await screen.findByRole("combobox", { name: editor.type.label })).toHaveTextContent(
      EDIT_TYPES.guardianship.option,
    );
    expect(
      roleOption({ name: RELATIONSHIP_FIXTURE.ciri.name, question: ROLE_QUESTIONS.guardianship }),
    ).toBeChecked();
    expect(saveButton()).toBeDisabled();
  });

  it("T1 R03 keeps a stored inverse member when its group is chosen again and sends no type with another change", async () => {
    stored = makeEditableRelationship({ bookStates: [STORED_STATE], type: "ward_of" });
    const { onClose } = renderEditor();

    await chooseType(EDIT_TYPES.guardianship);

    expect(saveButton()).toBeDisabled();
    expect(
      roleOption({ name: RELATIONSHIP_FIXTURE.ciri.name, question: ROLE_QUESTIONS.guardianship }),
    ).toBeChecked();

    await openSection(editor.advanced.section);
    await userEvent.click(canonicalSwitch());
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: { confirmWarnings: false, isCanonical: true },
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
  });

  it("T1 R09 holds Save for a new paired type until a role is chosen and focuses the role question instead of saving", async () => {
    renderEditor();

    await chooseType(EDIT_TYPES.ancestry);

    expect(
      roleOption({ name: RELATIONSHIP_FIXTURE.geralt.name, question: ROLE_QUESTIONS.ancestry }),
    ).not.toBeChecked();
    expect(
      roleOption({ name: RELATIONSHIP_FIXTURE.ciri.name, question: ROLE_QUESTIONS.ancestry }),
    ).not.toBeChecked();
    expect(saveButton()).toHaveAttribute("aria-disabled", "true");
    expect(saveButton()).toHaveAccessibleDescription(editor.role.required);

    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(
        roleOption({ name: RELATIONSHIP_FIXTURE.geralt.name, question: ROLE_QUESTIONS.ancestry }),
      ).toHaveFocus(),
    );
    expect(
      screen.getByRole("radiogroup", { name: ROLE_QUESTIONS.ancestry }),
    ).toHaveAccessibleDescription(editor.role.required);
    expect(writeRequests()).toEqual([]);
  });

  it.each([
    { ancestor: RELATIONSHIP_FIXTURE.geralt.name, type: "ancestor_of" },
    { ancestor: RELATIONSHIP_FIXTURE.ciri.name, type: "descendant_of" },
  ])(
    "T1 R03 saves the ancestry with $ancestor as the ancestor as $type, keeping the participants",
    async ({ ancestor, type }) => {
      const { onClose } = renderEditor();

      await chooseType(EDIT_TYPES.ancestry);
      await userEvent.click(roleOption({ name: ancestor, question: ROLE_QUESTIONS.ancestry }));
      await userEvent.click(saveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

      expect(writeRequests()).toEqual([
        {
          body: expect.objectContaining({ type }),
          method: "PATCH",
          path: PATHS.relationship,
        },
      ]);
      expect(writeRequests().at(0)?.body).not.toHaveProperty("sourceCharacterId");
    },
  );

  it("T1 R03 switches a catalog type to an own type through a PATCH that carries no direction", async () => {
    const { onClose } = renderEditor();

    await userEvent.click(await screen.findByRole("combobox", { name: editor.type.label }));
    await userEvent.click(screen.getByRole("button", { name: editor.type.ownType }));
    await userEvent.type(
      screen.getByRole("combobox", { name: editor.type.customLabel }),
      "названі брати",
    );
    await userEvent.click(
      roleOption({
        name: RELATIONSHIP_FIXTURE.geralt.name,
        question: editor.role.customQuestion.replace("{type}", "названі брати"),
      }),
    );
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: expect.objectContaining({
          category: "custom",
          customType: "названі брати",
          type: "custom",
        }),
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
    expect(writeRequests().at(0)?.body).not.toHaveProperty("directionality");
  });
});

describe("RelationshipEditorDialog edit: role direction", () => {
  const { ciri, geralt } = RELATIONSHIP_FIXTURE;
  const unrequited = editor.role.types.unrequited_love_for.question;

  function storeUnrequitedLove(overrides: Partial<CharacterRelationshipDetailsView> = {}) {
    stored = makeEditableRelationship({
      bookStates: [STORED_STATE],
      category: "romantic",
      type: "unrequited_love_for",
      ...overrides,
    });
    pairItems = [];
  }

  async function chooseRole(choice: RoleChoice) {
    await screen.findByRole("radiogroup", { name: choice.question });
    await userEvent.click(roleOption(choice));
  }

  it.each([
    { from: geralt, to: ciri },
    { from: ciri, to: geralt },
  ])("turns a one-way relationship held by $from.name over to $to.name", async ({ from, to }) => {
    storeUnrequitedLove({
      sourceCharacterId: from.id,
      sourceCharacterName: from.name,
      targetCharacterId: to.id,
      targetCharacterName: to.name,
    });
    const { onClose } = renderEditor();

    await chooseRole({ name: to.name, question: unrequited });
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: { confirmWarnings: false, sourceCharacterId: to.id },
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
  });

  it("turns a directed custom relationship over by its source alone", async () => {
    storeUnrequitedLove({ category: "custom", customType: "боржник", type: "custom" });
    const { onClose } = renderEditor();

    await chooseRole({
      name: ciri.name,
      question: editor.role.customQuestion.replace("{type}", "боржник"),
    });
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests().map(({ body }) => body)).toEqual([
      { confirmWarnings: false, sourceCharacterId: ciri.id },
    ]);
  });

  it("has nothing to save once the role is turned back", async () => {
    storeUnrequitedLove();
    renderEditor();

    await chooseRole({ name: ciri.name, question: unrequited });
    expect(saveButton()).toBeEnabled();
    await chooseRole({ name: geralt.name, question: unrequited });

    expect(saveButton()).toBeDisabled();
  });

  it("swaps an inverse pair by its type alone", async () => {
    const { onClose } = renderEditor();

    await chooseRole({ name: ciri.name, question: ROLE_QUESTIONS.guardianship });
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests().map(({ body }) => body)).toEqual([
      { category: "family", confirmWarnings: false, customType: null, type: "ward_of" },
    ]);
  });

  it("asks nobody for a role in a symmetric relationship", async () => {
    storeUnrequitedLove({ category: "family", directionality: "symmetric", type: "sibling_of" });
    renderEditor();

    await screen.findByRole("combobox", { name: editor.type.label });

    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("keeps each label with its character when the role is turned over", async () => {
    storeUnrequitedLove({ sourceLabel: "закоханий", targetLabel: "кохана" });
    const { onClose } = renderEditor();

    await chooseRole({ name: ciri.name, question: unrequited });
    await openSection(editor.advanced.section);
    expect(roleField("source")).toHaveValue("закоханий");
    await userEvent.clear(roleField("source"));
    await userEvent.type(roleField("source"), "друг");
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests().map(({ body }) => body)).toEqual([
      { confirmWarnings: false, sourceCharacterId: ciri.id, targetLabel: "друг" },
    ]);
  });

  it("names the other character by the gender the pair list knows", async () => {
    stored = makeEditableRelationship({
      bookStates: [STORED_STATE],
      type: "biological_parent_of",
    });
    pairItems = [
      makeRelationshipListItem({
        relationship: makeRelationshipEdge({
          source: { ...geralt, avatar: null, gender: "male" },
          target: { ...ciri, avatar: null, gender: "female" },
          type: "biological_parent_of",
        }),
      }),
    ];
    renderCharacterEditor();

    const question = await screen.findByRole("radiogroup", { name: editor.role.kinQuestion });

    await waitFor(() => expect(question).toHaveTextContent(/мати/i));
    expect(question).not.toHaveTextContent(/чи мати/i);
  });

  it("keeps the turned role and shows the refusal when the server finds a rule conflict", async () => {
    storeUnrequitedLove();
    ruleRefusals = [
      {
        code: "relationship_rule_conflict",
        findings: [{ relationshipId: null, rule: null, severity: "block" }],
      },
    ];
    const { onClose } = renderEditor();

    await chooseRole({ name: ciri.name, question: unrequited });
    await userEvent.click(saveButton());

    expect(await screen.findByRole("region", { name: rules.block.saveTitle })).toBeInTheDocument();
    expect(roleOption({ name: ciri.name, question: unrequited })).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("keeps the turned role next to the duplicate message", async () => {
    storeUnrequitedLove();
    duplicatePatches = 1;
    const { onClose } = renderEditor();

    await chooseRole({ name: ciri.name, question: unrequited });
    await userEvent.click(saveButton());

    expect(await screen.findByText(editor.errors.duplicate)).toBeInTheDocument();
    expect(roleOption({ name: ciri.name, question: unrequited })).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("RelationshipEditorDialog edit: pair rules", () => {
  it("saves a type change the server warns about after one confirmation, sending confirmWarnings: true exactly once", async () => {
    ruleRefusals = [
      {
        code: "relationship_rule_warning",
        findings: [{ relationshipId: null, rule: "lineage_cycle", severity: "warning" }],
      },
    ];
    const { onClose } = renderEditor();

    await chooseType(EDIT_TYPES.ancestry);
    await userEvent.click(
      roleOption({ name: RELATIONSHIP_FIXTURE.geralt.name, question: ROLE_QUESTIONS.ancestry }),
    );
    await userEvent.click(saveButton());
    const warning = await screen.findByRole("region", { name: rules.warning.title });
    const confirmation = within(warning).getByRole("checkbox", { name: rules.confirm });
    await waitFor(() => expect(saveButton()).toBeEnabled());

    expect(confirmation).not.toBeChecked();

    await userEvent.click(confirmation);
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: expect.objectContaining({ confirmWarnings: false, type: "ancestor_of" }),
        method: "PATCH",
        path: PATHS.relationship,
      },
      {
        body: expect.objectContaining({ confirmWarnings: true, type: "ancestor_of" }),
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
  });

  it("shows a server conflict with the hidden-type sentence, offers no confirmation and saves nothing on another click", async () => {
    pairItems = [
      makeRelationshipListItem(),
      makeRelationshipListItem({
        relationship: makeMaskedRelationshipEdge({ id: PAIR_RELATIONSHIP_IDS.hidden }),
      }),
    ];
    ruleRefusals = [
      {
        code: "relationship_rule_conflict",
        findings: [{ relationshipId: PAIR_RELATIONSHIP_IDS.hidden, rule: null, severity: "block" }],
      },
    ];
    const { onClose } = renderEditor();

    await chooseType(EDIT_TYPES.halfSiblings);
    await userEvent.click(saveButton());
    const notice = await screen.findByRole("region", { name: rules.block.saveTitle });
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await userEvent.click(saveButton());

    expect(
      within(notice).getByText(translateFinding("hidden", { severity: "block" })),
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: rules.confirm })).not.toBeInTheDocument();
    expect(writeMethods()).toEqual(["PATCH"]);
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("T3 R08 R09 asks for the pair list once and saves a description change of a rule-breaking relationship with no rule notice or confirmation", async () => {
    stored = makeEditableRelationship({
      bookStates: [STORED_STATE],
      directionality: "symmetric",
      type: "half_sibling_of",
    });
    pairItems = [
      makeRelationshipListItem({
        relationship: makeRelationshipEdge({
          directionality: "symmetric",
          type: "half_sibling_of",
        }),
      }),
      SIBLINGS_ITEM,
    ];
    const { onClose } = renderEditor();

    await screen.findByRole("heading", { name: othersSummary(1) });
    await rewriteDescription();

    expect(requestsTo(PATHS.pair)).toHaveLength(1);
    expect(screen.queryByRole("region", { name: rules.block.saveTitle })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: rules.confirm })).not.toBeInTheDocument();

    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeMethods()).toEqual(["PUT"]);
  });

  it("T3 R01 places the pair rule notice between the «Зв’язок» card and the book details", async () => {
    pairItems = [makeRelationshipListItem(), SIBLINGS_ITEM];
    renderEditor();

    await chooseType(EDIT_TYPES.halfSiblings);
    const notice = await screen.findByRole("heading", { name: rules.block.saveTitle });
    const headings = screen.getAllByRole("heading");
    const typeCard = screen.getByRole("heading", { level: 3, name: editor.type.section });
    const bookDetails = screen.getByRole("heading", { level: 3, name: editor.book.detailsTitle });

    expect(headings.indexOf(typeCard)).toBeLessThan(headings.indexOf(notice));
    expect(headings.indexOf(notice)).toBeLessThan(headings.indexOf(bookDetails));
  });

  it("keeps Save aria-disabled for a type that the pair list blocks, and a click focuses the notice instead of saving", async () => {
    pairItems = [makeRelationshipListItem(), SIBLINGS_ITEM];
    renderEditor();

    await chooseType(EDIT_TYPES.halfSiblings);
    const heading = await screen.findByRole("heading", { name: rules.block.saveTitle });

    expect(saveButton()).toHaveAttribute("aria-disabled", "true");
    expect(saveButton()).toHaveAccessibleDescription(
      translateFinding("block", {
        candidate: editor.type.catalogLabels.half_sibling_of,
        existing: SIBLINGS_PAIR_TITLE,
      }),
    );

    await userEvent.click(saveButton());

    expect(heading).toHaveFocus();
    expect(writeRequests()).toEqual([]);
  });

  it("keeps Save aria-disabled for a type that the pair list warns about until the warning is confirmed, and a click focuses the confirmation instead of saving", async () => {
    pairItems = [makeRelationshipListItem(), SIBLINGS_ITEM];
    renderEditor();

    await chooseType(EDIT_TYPES.ancestry);
    await userEvent.click(
      roleOption({ name: RELATIONSHIP_FIXTURE.geralt.name, question: ROLE_QUESTIONS.ancestry }),
    );
    const confirmation = await screen.findByRole("checkbox", { name: rules.confirm });

    expect(confirmation).not.toBeChecked();
    expect(saveButton()).toHaveAttribute("aria-disabled", "true");
    expect(saveButton()).toHaveAccessibleDescription(rules.confirm);

    await userEvent.click(saveButton());

    expect(confirmation).toHaveFocus();
    expect(writeRequests()).toEqual([]);
  });

  it("announces the warning title through the status region once the pair list warns about the chosen type", async () => {
    pairItems = [makeRelationshipListItem(), SIBLINGS_ITEM];
    renderEditor();

    await chooseType(EDIT_TYPES.ancestry);
    await userEvent.click(
      roleOption({ name: RELATIONSHIP_FIXTURE.geralt.name, question: ROLE_QUESTIONS.ancestry }),
    );
    await screen.findByRole("region", { name: rules.warning.title });

    expect(screen.getAllByRole("status").map((region) => region.textContent)).toContain(
      rules.warning.title,
    );
  });

  it("saves a type that the pair list warns about with exactly one PATCH carrying confirmWarnings: true once the warning is confirmed", async () => {
    pairItems = [makeRelationshipListItem(), SIBLINGS_ITEM];
    const { onClose } = renderEditor();

    await chooseType(EDIT_TYPES.ancestry);
    await userEvent.click(
      roleOption({ name: RELATIONSHIP_FIXTURE.geralt.name, question: ROLE_QUESTIONS.ancestry }),
    );
    await userEvent.click(await screen.findByRole("checkbox", { name: rules.confirm }));
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: expect.objectContaining({ confirmWarnings: true, type: "ancestor_of" }),
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
  });
});

describe("RelationshipEditorDialog edit: roles", () => {
  it("R43 §7.2 E01 shows both stored roles exactly as saved and keeps them once suggestions load", async () => {
    stored = makeEditableRelationship({
      bookStates: [STORED_STATE],
      sourceLabel: "старший  НАСТАВНИК",
      targetLabel: "Учениця Ґеральта",
    });
    renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.click(roleField("source"));
    await screen.findByRole("option", { name: ROLES.partial.label });
    await userEvent.tab();

    expect(roleField("source")).toHaveValue("старший  НАСТАВНИК");
    expect(roleField("target")).toHaveValue("Учениця Ґеральта");
    expect(saveButton()).toBeDisabled();
  });

  it("§7.2 E02 E09 saves new roles for both sides in the PATCH alone, with no dictionary write", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.type(roleField("source"), "охоронець");
    await userEvent.type(roleField("target"), "підопічна");
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: {
          confirmWarnings: false,
          sourceCharacterId: RELATIONSHIP_FIXTURE.geralt.id,
          sourceLabel: "охоронець",
          targetLabel: "підопічна",
        },
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
  });

  it("E05 lists the saved role matching the typed text first and fills in its saved spelling", async () => {
    renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.type(roleField("source"), "наставник");
    await waitFor(() => expect(suggestedRoles()).toEqual([ROLES.exact.label, ROLES.partial.label]));
    await userEvent.click(screen.getByRole("option", { name: ROLES.exact.label }));

    expect(roleField("source")).toHaveValue(ROLES.exact.label);
  });

  it("§7.2 offers the typed role as the first row and keeps the typed text when it is chosen", async () => {
    renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.type(roleField("source"), "Старший");
    await waitFor(() =>
      expect(suggestedRoles()).toEqual([typedRoleLabel("Старший"), ROLES.partial.label]),
    );
    await userEvent.click(screen.getByRole("option", { name: typedRoleLabel("Старший") }));

    expect(roleField("source")).toHaveValue("Старший");
    expect(
      screen.queryByRole("listbox", { name: labels.suggestions.list }),
    ).not.toBeInTheDocument();
  });

  it("§7.2 applies the typed role with its runs of spaces collapsed and the ends trimmed", async () => {
    renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.type(roleField("source"), "  Старший    учень ");
    await userEvent.click(
      await screen.findByRole("option", { name: typedRoleLabel("Старший учень") }),
    );

    expect(roleField("source")).toHaveValue("Старший учень");
  });

  it("§7.2 E07 asks for a second character before searching, then searches by the typed term", async () => {
    renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.type(roleField("source"), "н");

    expect(roleField("source")).toHaveAccessibleDescription(labels.suggestions.searchHint);

    await userEvent.type(roleField("source"), "а");

    await waitFor(() => expect(roleSearchTerms()).toEqual(["на"]));
  });

  it("§7.2 Enter fills the role from the active suggestion without submitting the form", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(roleField("source"));
    await screen.findByRole("option", { name: ROLES.partial.label });

    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("option", { name: ROLES.exact.label, selected: true });
    await userEvent.keyboard("{Enter}");

    expect(roleField("source")).toHaveValue(ROLES.exact.label);
    expect(saveButton()).toBeEnabled();
    expect(writeRequests()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("§7.2 Escape closes the suggestions and keeps the typed role without leaving the editor", async () => {
    renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.type(roleField("source"), "охорон");
    await screen.findByRole("listbox", { name: labels.suggestions.list });

    await userEvent.keyboard("{Escape}");

    expect(
      screen.queryByRole("listbox", { name: labels.suggestions.list }),
    ).not.toBeInTheDocument();
    expect(roleField("source")).toHaveAttribute("aria-expanded", "false");
    expect(roleField("source")).not.toHaveAttribute("aria-controls");
    expect(roleField("source")).toHaveValue("охорон");
    expect(
      screen.queryByRole("alertdialog", { name: messages.common.discardChanges.title }),
    ).not.toBeInTheDocument();
  });

  it("E08 announces a suggestions failure as a status outside the list, with no alert or retry button", async () => {
    failingSuggestions = 1;
    renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(roleField("source"));

    const status = await screen.findByText(labels.suggestions.error);

    expect(status).toHaveRole("status");
    expect(screen.getByRole("listbox", { name: labels.suggestions.list })).not.toContainElement(
      status,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.common.retry })).not.toBeInTheDocument();
  });

  it("E08 brings the suggestions back from the retry option", async () => {
    failingSuggestions = 1;
    renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(roleField("source"));

    await userEvent.click(await screen.findByRole("option", { name: messages.common.retry }));

    expect(await screen.findByRole("option", { name: ROLES.exact.label })).toBeInTheDocument();
  });

  it("E08 highlights the lone retry option so Enter brings the suggestions back without saving", async () => {
    failingSuggestions = 1;
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);
    await userEvent.click(roleField("source"));

    await screen.findByRole("option", { name: messages.common.retry, selected: true });
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("option", { name: ROLES.exact.label })).toBeInTheDocument();
    expect(writeRequests()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("E08 still saves a typed role while its suggestions fail to load", async () => {
    failingSuggestions = Number.POSITIVE_INFINITY;
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.type(roleField("source"), "охоронець");
    await screen.findByText(labels.suggestions.error);
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: {
          confirmWarnings: false,
          sourceCharacterId: RELATIONSHIP_FIXTURE.geralt.id,
          sourceLabel: "охоронець",
        },
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
  });

  it("E09 sends nothing when an edited role is discarded", async () => {
    const { onClose } = renderEditor();
    await openSection(editor.advanced.section);

    await userEvent.type(roleField("source"), "охоронець");
    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.discardChanges.confirm }),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([]);
  });
});

describe("RelationshipEditorDialog edit: custom type", () => {
  beforeEach(() => {
    stored = makeEditableRelationship({
      bookStates: [STORED_STATE],
      category: "custom",
      customType: "побратими",
      directionality: "symmetric",
      type: "custom",
    });
  });

  it("T12 §6.4 asks only for saved custom types with the edge's own direction", async () => {
    renderEditor();

    await userEvent.click(await screen.findByRole("combobox", { name: editor.type.customLabel }));
    await waitFor(() => expect(requestsTo(PATHS.customTypes)).not.toHaveLength(0));
    const directions = requestsTo(PATHS.customTypes).map((request) =>
      request.searchParams.get("directionality"),
    );

    expect(new Set(directions)).toEqual(new Set(["symmetric"]));
  });

  it("T12 §6.4 renames the custom type through a PATCH that carries no direction", async () => {
    const { onClose } = renderEditor();
    const field = await screen.findByRole("combobox", { name: editor.type.customLabel });

    await userEvent.clear(field);
    await userEvent.type(field, "названі брати");
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([
      {
        body: expect.objectContaining({ customType: "названі брати" }),
        method: "PATCH",
        path: PATHS.relationship,
      },
    ]);
    expect(writeRequests().at(0)?.body).not.toHaveProperty("directionality");
  });

  it("§6.4 saves a typed custom name while its suggestions fail to load", async () => {
    failingSuggestions = Number.POSITIVE_INFINITY;
    const { onClose } = renderEditor();
    const field = await screen.findByRole("combobox", { name: editor.type.customLabel });

    await userEvent.clear(field);
    await userEvent.type(field, "названі брати");
    await screen.findByText(editor.customType.error);
    await userEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(writeMethods()).toEqual(["PATCH"]);
  });

  it("R32 focuses the custom type name on open and leaves its suggestions closed", async () => {
    renderEditor();
    const field = await screen.findByRole("combobox", { name: editor.type.customLabel });

    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAttribute("aria-required", "true");
    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(field).not.toHaveAttribute("aria-controls");
    expect(
      screen.queryByRole("listbox", { name: editor.customType.suggestions }),
    ).not.toBeInTheDocument();
    expect(requestsTo(PATHS.customTypes)).toEqual([]);
  });

  it("R32 reopens the suggestions with ArrowDown after Escape and applies the highlighted saved type with Enter without saving", async () => {
    savedCustomTypes = [CUSTOM_TYPES.named, CUSTOM_TYPES.exact];
    const exactMatch = new RegExp(`^${CUSTOM_TYPES.exact.name}`);
    const { onClose } = renderEditor();
    const field = await screen.findByRole("combobox", { name: editor.type.customLabel });
    await userEvent.click(field);
    await screen.findByRole("option", { name: exactMatch });

    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("listbox", { name: editor.customType.suggestions }),
    ).not.toBeInTheDocument();
    expect(field).toHaveAttribute("aria-expanded", "false");
    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("option", { name: exactMatch, selected: true });
    expect(field).toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard("{Enter}");

    expect(field).toHaveValue(CUSTOM_TYPES.exact.name);
    expect(
      screen.queryByRole("listbox", { name: editor.customType.suggestions }),
    ).not.toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
    expect(writeRequests()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("§6.4 lists the saved type matching the typed name first, with no offer to use the typed text", async () => {
    savedCustomTypes = [CUSTOM_TYPES.named, CUSTOM_TYPES.exact];
    renderEditor();

    await userEvent.click(await screen.findByRole("combobox", { name: editor.type.customLabel }));
    const list = await screen.findByRole("listbox", { name: editor.customType.suggestions });
    await within(list).findByRole("option", { name: new RegExp(`^${CUSTOM_TYPES.named.name}`) });
    const options = within(list).getAllByRole("option");

    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAccessibleName(new RegExp(`^${CUSTOM_TYPES.exact.name}`));
  });

  it("§6.4 offers the typed name with its spaces collapsed as the first option and applies it on click", async () => {
    savedCustomTypes = [CUSTOM_TYPES.named, CUSTOM_TYPES.exact];
    renderEditor();
    const field = await screen.findByRole("combobox", { name: editor.type.customLabel });

    await userEvent.clear(field);
    await userEvent.type(field, "  названі   брати ");
    const typedName = await screen.findByRole("option", {
      name: editor.customType.useTyped.replace("{name}", "названі брати"),
    });
    const list = screen.getByRole("listbox", { name: editor.customType.suggestions });
    expect(within(list).getAllByRole("option")[0]).toBe(typedName);
    await userEvent.click(typedName);

    expect(field).toHaveValue("названі брати");
    expect(field).toHaveFocus();
  });
});
