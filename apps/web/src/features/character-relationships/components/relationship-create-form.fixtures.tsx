import type { CharacterRelationshipDetailsView, Nullable } from "@app/shared";

import { createTranslator } from "next-intl";
import { expect, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipDetailsOpener } from "../model/relationship-adapter";
import type { RelationshipAuthoringContext } from "../model/relationship-authoring";
import type { RelationshipParticipant } from "../model/relationship-form-schema";

import {
  makeCharacterPage,
  makeEditableRelationship,
  makeRelationshipPage,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipEditorDialog } from "./relationship-editor-dialog";
import { useRelationshipAuthoring } from "./use-relationship-authoring";

type CreateSection = "positions" | "spoilers" | "state";

type Reply = Promise<Response> | Response;

type RoleChoice = { name: string; question: string };

type RoleSummaryGender = "female" | "male" | "other";

type RoleSummaryType = "ancestor_of" | "guardian_of" | "mentor_of";

type TypeChoice = { option: string; search: string };

const editor = messages.relationships.editor;
const types = messages.relationships.types;
const roleCopy = editor.role;

const translateRole = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.editor.role",
});

const ROLE_PREVIEW_TEXT = { ignore: "[aria-live]", selector: "p" } as const;

export const CREATE_QUESTIONS = {
  ancestry: roleCopy.types.ancestor_of.question,
  distrust: roleCopy.types.distrusts.question,
  guardianship: roleCopy.types.guardian_of.question,
  kinship: roleCopy.kinQuestion,
  mentorship: roleCopy.types.mentor_of.question,
} as const;

export const CREATE_TYPES = {
  ancestry: {
    option: editor.type.catalogLabels.ancestor_of,
    search: types.ancestor_of,
  },
  distrust: { option: types.distrusts, search: types.distrusts },
  friendship: { option: types.friend_of, search: types.friend_of },
  guardianship: {
    option: editor.type.catalogLabels.guardian_of,
    search: types.guardian_of,
  },
  mentorship: { option: typePairLabel(types.mentor_of, types.pupil_of), search: types.mentor_of },
  parenthood: {
    option: editor.type.catalogLabels.biological_parent_of,
    search: types.biological_parent_of,
  },
  siblings: { option: types.sibling_of, search: types.sibling_of },
} as const satisfies Record<string, TypeChoice>;

const SERIES_ID = "5a5a5a5a-0000-4000-8000-000000000003";

export const CREATE_API = {
  customTypes: "/api/character-relationship-custom-types",
  relationships: "/api/character-relationships",
} as const;

export const CREATE_BOOKS = {
  first: RELATIONSHIP_FIXTURE.book,
  second: RELATIONSHIP_FIXTURE.secondBook,
} as const;

export const CREATE_PEOPLE = {
  ciri: { avatarUrl: null, ...RELATIONSHIP_FIXTURE.ciri },
  geralt: { avatarUrl: null, ...RELATIONSHIP_FIXTURE.geralt },
  yennefer: { avatarUrl: null, ...RELATIONSHIP_FIXTURE.yennefer },
} as const satisfies Record<string, RelationshipParticipant>;

export const CREATE_CONTEXTS = {
  book: {
    bookOptions: [CREATE_BOOKS.first],
    scope: { bookId: CREATE_BOOKS.first.id, kind: "book" },
  },
  characterInBook: {
    bookOptions: [CREATE_BOOKS.first],
    focusCharacter: CREATE_PEOPLE.geralt,
    scope: {
      characterId: CREATE_PEOPLE.geralt.id,
      contextBookId: CREATE_BOOKS.first.id,
      kind: "character",
    },
  },
  globalCharacter: {
    bookOptions: [CREATE_BOOKS.first, CREATE_BOOKS.second],
    focusCharacter: CREATE_PEOPLE.geralt,
    scope: { characterId: CREATE_PEOPLE.geralt.id, contextBookId: null, kind: "character" },
  },
  globalCharacterWithOneBook: {
    bookOptions: [CREATE_BOOKS.first],
    focusCharacter: CREATE_PEOPLE.geralt,
    scope: { characterId: CREATE_PEOPLE.geralt.id, contextBookId: null, kind: "character" },
  },
  globalCharacterWithoutBooks: {
    bookOptions: [],
    focusCharacter: CREATE_PEOPLE.geralt,
    scope: { characterId: CREATE_PEOPLE.geralt.id, contextBookId: null, kind: "character" },
  },
  series: {
    bookOptions: [CREATE_BOOKS.first, CREATE_BOOKS.second],
    scope: { contextBookId: CREATE_BOOKS.second.id, kind: "series", seriesId: SERIES_ID },
  },
  seriesWithoutBooks: {
    bookOptions: [],
    scope: { contextBookId: null, kind: "series", seriesId: SERIES_ID },
  },
  seriesWithoutContext: {
    bookOptions: [CREATE_BOOKS.first, CREATE_BOOKS.second],
    scope: { contextBookId: null, kind: "series", seriesId: SERIES_ID },
  },
} as const satisfies Record<string, RelationshipAuthoringContext>;

export const CREATE_DEFAULT_BOOK_STATE = {
  description: null,
  endedAudioSeconds: null,
  endedChapter: null,
  endedPage: null,
  hideRelationshipAsSpoiler: false,
  introducedAudioSeconds: null,
  introducedChapter: null,
  introducedPage: null,
  isDescriptionSpoiler: false,
  isTypeSpoiler: false,
  status: "active",
} as const;

export const CREATE_DESCRIPTION = "Ґеральт забирає Цірі з Цинтри.";

const createApi = {
  checkReplies: new Array<Reply>(),
  createReplies: new Array<Reply>(),
  customTypes: (): Response => jsonResponse(makeCharacterPage([])),
  editables: new Array<CharacterRelationshipDetailsView>(),
  fetchMock: vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(),
  pairReplies: new Array<Reply>(),
  rosterReplies: new Array<Response>(),
};

export async function chooseGuardianship() {
  await pickParticipant({ name: CREATE_PEOPLE.geralt.name, slot: editor.participants.source });
  await pickParticipant({ name: CREATE_PEOPLE.ciri.name, slot: editor.participants.target });
  await pickType(CREATE_TYPES.guardianship);
  await pickRole({ name: CREATE_PEOPLE.geralt.name, question: CREATE_QUESTIONS.guardianship });
}

export function combobox(name: string): HTMLElement {
  return screen.getByRole("combobox", { name });
}

export function createBodies(): unknown[] {
  return createApi.fetchMock.mock.calls.flatMap(([input, init]) => {
    const url = new URL(String(input), "http://localhost");
    if (init?.method !== "POST" || url.pathname !== CREATE_API.relationships) return [];
    const body: unknown = JSON.parse(String(init.body));
    return [body];
  });
}

export function createButton(): HTMLElement {
  return screen.getByRole("button", { name: editor.actions.create });
}

export function descriptionField(): HTMLElement {
  return screen.getByRole("textbox", {
    name: `${editor.state.description} ${editor.state.optional}`,
  });
}

export function endingWith(text: string): RegExp {
  return new RegExp(`${text}$`);
}

export function getRequests(): URL[] {
  return createApi.fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? "GET").toUpperCase() === "GET")
    .map(([input]) => new URL(String(input), "http://localhost"));
}

export function installCreateApi() {
  Element.prototype.scrollIntoView = vi.fn();
  createApi.checkReplies = [];
  createApi.createReplies = [];
  createApi.customTypes = () => jsonResponse(makeCharacterPage([]));
  createApi.editables = [];
  createApi.pairReplies = [];
  createApi.rosterReplies = [];
  createApi.fetchMock.mockReset();
  createApi.fetchMock.mockImplementation(respond);
  vi.stubGlobal("fetch", createApi.fetchMock);
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

export async function openSection(section: CreateSection) {
  if (sectionTrigger(section).getAttribute("aria-expanded") === "false") {
    await userEvent.click(sectionTrigger(section));
  }
  await waitFor(() => expect(sectionTrigger(section)).toHaveAttribute("aria-expanded", "true"));
}

export function pairRequests(): URL[] {
  return getRequests().filter((url) => url.pathname === CREATE_API.relationships);
}

export function pairSummary({
  first,
  second,
  title,
}: {
  first: RelationshipParticipant;
  second: RelationshipParticipant;
  title: string;
}): string {
  return roleCopy.pairSummary
    .replace("{first}", first.name)
    .replace("{second}", second.name)
    .replace("{title}", title);
}

export async function pickParticipant({ name, slot }: { name: string; slot: string }) {
  await userEvent.click(combobox(slot));
  await userEvent.click(await screen.findByRole("option", { name: endingWith(name) }));
}

export async function pickRole(choice: RoleChoice) {
  await userEvent.click(roleOption(choice));
}

export async function pickType({ option, search }: TypeChoice) {
  await userEvent.click(combobox(editor.type.label));
  await userEvent.type(screen.getByPlaceholderText(editor.type.search), search);
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

export function positionsTrigger(): HTMLElement {
  return sectionTrigger("positions");
}

export function queryRolePreview(summary: string): Nullable<HTMLElement> {
  return screen.queryByText((_, element) => element?.textContent === summary, ROLE_PREVIEW_TEXT);
}

export function queueCheckReplies(...replies: Reply[]) {
  createApi.checkReplies.push(...replies);
}

export function queueCreateReplies(...replies: Reply[]) {
  createApi.createReplies.push(...replies);
}

export function queuePairReplies(...replies: Reply[]) {
  createApi.pairReplies.push(...replies);
}

export function queueRosterReplies(...replies: Response[]) {
  createApi.rosterReplies.push(...replies);
}

export function renderCreate(context: RelationshipAuthoringContext) {
  const onClose = vi.fn<() => void>();
  renderWithProviders(
    <RelationshipEditorDialog {...context} onClose={onClose} open target={{ mode: "create" }} />,
  );
  return { onClose };
}

export async function renderCreateFromAuthoring(context: RelationshipAuthoringContext) {
  const onOpenDetails = vi.fn<RelationshipDetailsOpener>();
  renderWithProviders(<CreateAuthoringHost context={context} onOpenDetails={onOpenDetails} />);
  await userEvent.click(
    screen.getByRole("button", { name: messages.relationships.toolbar.create }),
  );
  await screen.findByRole("dialog", { name: editor.createTitle });
  return { onOpenDetails };
}

export function respondToCustomTypes(reply: () => Response) {
  createApi.customTypes = reply;
}

export function respondToEditable(relationship: CharacterRelationshipDetailsView) {
  createApi.editables.push(relationship);
}

export function roleGroup(question: string): HTMLElement {
  return screen.getByRole("radiogroup", { name: question });
}

export function roleOption({ name, question }: RoleChoice): HTMLElement {
  return within(roleGroup(question)).getByRole("radio", { name });
}

export function rolePreview(summary: string): HTMLElement {
  return screen.getByText((_, element) => element?.textContent === summary, ROLE_PREVIEW_TEXT);
}

export function roleSummary({
  gender = "other",
  source,
  target,
  type,
}: {
  gender?: RoleSummaryGender;
  source: RelationshipParticipant;
  target: RelationshipParticipant;
  type: RoleSummaryType;
}): string {
  return translateRole.markup(`types.${type}.summary`, {
    gender,
    source: source.name,
    strong: (chunks: string) => chunks,
    target: target.name,
  });
}

export function rosterPaths(): string[] {
  return [...new Set(getRequests().map((url) => url.pathname))].filter(isRosterPath);
}

export function sectionTrigger(section: CreateSection): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${editor[section].section}`) });
}

export function spoilersTrigger(): HTMLElement {
  return sectionTrigger("spoilers");
}

export function stateTrigger(): HTMLElement {
  return sectionTrigger("state");
}

export async function submitAndWaitForClose(onClose: () => void) {
  await userEvent.click(createButton());
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
}

export function typePairLabel(roleA: string, roleB: string): string {
  return editor.type.pair.replace("{roleA}", roleA).replace("{roleB}", roleB);
}

export function writeRequests(): string[] {
  return createApi.fetchMock.mock.calls.flatMap(([input, init]) => {
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET") return [];
    return [`${method} ${new URL(String(input), "http://localhost").pathname}`];
  });
}

function CreateAuthoringHost({
  context,
  onOpenDetails,
}: {
  context: RelationshipAuthoringContext;
  onOpenDetails: RelationshipDetailsOpener;
}) {
  const authoring = useRelationshipAuthoring({ ...context, onOpenDetails });

  return (
    <>
      <button onClick={authoring.actions.onCreate} type="button">
        {messages.relationships.toolbar.create}
      </button>
      {authoring.dialogs}
    </>
  );
}

function isRosterPath(pathname: string): boolean {
  return /^\/api\/books\/[^/]+\/characters$/.test(pathname);
}

function respond(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://localhost");
  const method = (init?.method ?? "GET").toUpperCase();
  if (method === "GET" && url.pathname === CREATE_API.customTypes) {
    return Promise.resolve(createApi.customTypes());
  }
  if (method === "GET" && url.pathname === CREATE_API.relationships) {
    return Promise.resolve(createApi.pairReplies.shift() ?? jsonResponse(makeRelationshipPage([])));
  }
  const editable = createApi.editables.find(
    (relationship) => url.pathname === `${CREATE_API.relationships}/${relationship.id}/edit`,
  );
  if (method === "GET" && editable !== undefined) {
    return Promise.resolve(jsonResponse(editable));
  }
  if (method === "GET" && isRosterPath(url.pathname)) {
    const roster = [CREATE_PEOPLE.geralt, CREATE_PEOPLE.ciri, CREATE_PEOPLE.yennefer];
    const checkedIds = url.searchParams.getAll("characterIds");
    if (checkedIds.length > 0) {
      const checked = roster.filter(({ id }) => checkedIds.includes(id));
      return Promise.resolve(
        createApi.checkReplies.shift() ??
          jsonResponse(makeCharacterPage(checked.map(makeRosterCharacter))),
      );
    }
    return Promise.resolve(
      createApi.rosterReplies.shift() ??
        jsonResponse(makeCharacterPage(roster.map(makeRosterCharacter))),
    );
  }
  if (method === "POST" && url.pathname === CREATE_API.relationships) {
    return Promise.resolve(
      createApi.createReplies.shift() ?? jsonResponse(makeEditableRelationship(), 201),
    );
  }
  return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
}
