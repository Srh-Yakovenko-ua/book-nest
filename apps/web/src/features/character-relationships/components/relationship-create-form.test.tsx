import "@testing-library/jest-dom/vitest";

import type { CharacterRelationshipCustomTypeView } from "@app/shared";
import type { ReactNode } from "react";
import type { Action, ExternalToast } from "sonner";

import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { stubTextMetrics } from "@/features/quotes/model/quotes.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import {
  makeCharacterPage,
  makeEditableBookState,
  makeEditableRelationship,
  makeRelationshipAvatar,
  makeRelationshipBookState,
  makeRelationshipEdge,
  makeRelationshipListItem,
  makeRelationshipPage,
  makeRelationshipParticipant,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import {
  chooseGuardianship,
  combobox,
  CREATE_API,
  CREATE_BOOKS,
  CREATE_CONTEXTS,
  CREATE_DEFAULT_BOOK_STATE,
  CREATE_DESCRIPTION,
  CREATE_PEOPLE,
  CREATE_ROLES,
  CREATE_TYPES,
  createBodies,
  createButton,
  descriptionField,
  detailsTrigger,
  directedSentence,
  endingWith,
  expandDetails,
  getRequests,
  installCreateApi,
  jsonResponse,
  pairRequests,
  pickParticipant,
  pickType,
  positionsTrigger,
  queueCreateReplies,
  queuePairReplies,
  queueRosterReplies,
  renderCreate,
  renderCreateFromAuthoring,
  respondToCustomTypes,
  respondToEditable,
  rolesOption,
  rosterPaths,
  sideRole,
  spoilersTrigger,
  submitAndWaitForClose,
  typePairLabel,
  writeRequests,
} from "./relationship-create-form.fixtures";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const copy = messages.relationships;
const editor = copy.editor;
const discardChanges = messages.common.discardChanges;

const { first: BOOK, second: SECOND_BOOK } = CREATE_BOOKS;
const { ciri: CIRI, geralt: GERALT, yennefer: YENNEFER } = CREATE_PEOPLE;

const SIDE_ROLES = {
  distrusts: copy.types.distrusts.toLocaleLowerCase("uk"),
  friend: copy.types.friend_of.toLocaleLowerCase("uk"),
  mentor: copy.types.mentor_of.toLocaleLowerCase("uk"),
  pupil: copy.types.pupil_of.toLocaleLowerCase("uk"),
} as const;

const ROLE_TEXT = {
  ciriDistrustsGeralt: directedSentence({
    source: CIRI,
    target: GERALT,
    type: SIDE_ROLES.distrusts,
  }),
  ciriFriend: sideRole({ name: CIRI.name, role: SIDE_ROLES.friend }),
  ciriGuardsGeralt: rolesOption(
    { name: GERALT.name, role: CREATE_ROLES.ward },
    { name: CIRI.name, role: CREATE_ROLES.guardian },
  ),
  friends: rolesOption(
    { name: GERALT.name, role: SIDE_ROLES.friend },
    { name: CIRI.name, role: SIDE_ROLES.friend },
  ),
  geraltDistrustsCiri: directedSentence({
    source: GERALT,
    target: CIRI,
    type: SIDE_ROLES.distrusts,
  }),
  geraltFriend: sideRole({ name: GERALT.name, role: SIDE_ROLES.friend }),
  geraltGuardsCiri: rolesOption(
    { name: GERALT.name, role: CREATE_ROLES.guardian },
    { name: CIRI.name, role: CREATE_ROLES.ward },
  ),
  geraltGuardsCiriListedFromCiri: rolesOption(
    { name: CIRI.name, role: CREATE_ROLES.ward },
    { name: GERALT.name, role: CREATE_ROLES.guardian },
  ),
  geraltMentorsCiri: rolesOption(
    { name: GERALT.name, role: SIDE_ROLES.mentor },
    { name: CIRI.name, role: SIDE_ROLES.pupil },
  ),
} as const;

const EXISTING_IDS = {
  conflict: "rel-conflict",
  created: "rel-created",
  friendship: "rel-friendship",
  reversedDistrust: "rel-reversed-distrust",
  reversedGuardianship: "rel-reversed-guardianship",
  ward: "rel-ward",
} as const;

const QUALIFIED_CIRI = { id: CIRI.id, name: "Цірі (Ластівка)", qualifier: "Ластівка" } as const;

const SAVED_CUSTOM_TYPES = {
  directed: { directionality: "directed", id: "custom-type-2", name: "Сюзерен" },
  symmetric: { directionality: "symmetric", id: "custom-type-1", name: "Побратими" },
} as const satisfies Record<string, CharacterRelationshipCustomTypeView>;

const LIST_METRICS = {
  clientHeight: 240,
  properties: ["clientHeight", "scrollHeight", "scrollTop"],
  rowHeight: 40,
} as const;

const SERVER_REPLIES = {
  bookContextInvalid: {
    code: "relationship_book_context_invalid",
    message: "Both characters must appear in the book",
  },
  duplicate: { code: "relationship_duplicate", message: "This relationship already exists" },
  selfReference: {
    code: "relationship_self_reference",
    message: "A character cannot be related to itself",
  },
  serverError: { message: "Internal server error" },
} as const;

const STANDARD_CATALOG = {
  categories: [
    "family",
    "romantic",
    "social",
    "conflict",
    "mentorship",
    "hierarchy",
    "supernatural",
  ],
  portionRows: 12,
} as const;

const PICKER_OPTIONS = {
  conflict: [
    "enemy_of",
    "rival_of",
    ["betrayed", "betrayed_by"],
    ["hunts", "hunted_by"],
    "opposes",
    "feud_with",
  ],
  family: [
    ["biological_parent_of", "biological_child_of"],
    ["adoptive_parent_of", "adoptive_child_of"],
    ["step_parent_of", "step_child_of"],
    ["guardian_of", "ward_of"],
    ["ancestor_of", "descendant_of"],
    "sibling_of",
    "half_sibling_of",
    "step_sibling_of",
    "twin_of",
    "spouse_of",
    "ex_spouse_of",
    "relative_of",
  ],
  hierarchy: [
    ["leader_of", "subordinate_of"],
    ["commander_of", "serves_under"],
    ["employer_of", "employee_of"],
    ["master_of", "servant_of"],
    "member_of_same_group",
    ["rules_over", "subject_of"],
  ],
  mentorship: [
    ["mentor_of", "pupil_of"],
    ["student_of", "teacher_of"],
    ["protector_of", "protected_by"],
    ["healer_of", "patient_of"],
  ],
  romantic: [
    "partner_of",
    "ex_partner_of",
    "romantic_interest_of",
    "mutual_romantic_interest",
    "engaged_to",
    "romantic_tension_with",
    "unrequited_love_for",
  ],
  social: [
    "friend_of",
    "best_friend_of",
    "ally_of",
    "acquaintance_of",
    "companion_of",
    "neighbor_of",
    "trusted_by",
    "distrusts",
  ],
  supernatural: [
    ["creator_of", "creation_of"],
    ["summoner_of", "summoned_by"],
    "magically_bonded_to",
    "soulmate_of",
    "blood_bonded_to",
    ["possesses", "possessed_by"],
    "shares_body_with",
    "reincarnation_of",
    "clone_of",
  ],
} as const satisfies Record<StandardCategory, readonly PickerOption[]>;

const TYPED_TEXT = {
  ownType: { collapsed: "Кровні брати", typed: "  Кровні   брати  " },
  typeSearch: "Колишн",
} as const;

const BLOCKING_FAMILY_CYCLES = [
  { details: { severity: "conflict" }, reason: "a conflict" },
  { details: undefined, reason: "no severity" },
] as const;

const PAIR_IN_BOOK_CONTEXTS = [
  {
    case: "a character page inside a book",
    choosePair: () => pickParticipant({ name: CIRI.name, slot: editor.participants.target }),
    context: CREATE_CONTEXTS.characterInBook,
  },
  {
    case: "a series with a context book",
    choosePair: () => chooseBothParticipants(),
    context: CREATE_CONTEXTS.series,
  },
] as const;

const PAIR_REQUEST = {
  otherCharacterId: CIRI.id,
  pageNumber: "1",
  pageSize: "100",
  scope: "character",
  scopeId: GERALT.id,
} as const;

type CatalogTypeKey = keyof typeof copy.types;

type PickerOption = CatalogTypeKey | readonly [CatalogTypeKey, CatalogTypeKey];

type StandardCategory = (typeof STANDARD_CATALOG.categories)[number];

async function chooseBook(title: string) {
  await userEvent.click(combobox(editor.book.label));
  await userEvent.click(await screen.findByRole("option", { name: title }));
}

async function chooseBothParticipants() {
  await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
  await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
}

async function chooseMatchedGuardianship() {
  queuePairReplies(
    jsonResponse(
      makeRelationshipPage([
        makeRelationshipListItem({
          relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
        }),
      ]),
    ),
  );
  const { onOpenDetails } = await renderCreateFromAuthoring(CREATE_CONTEXTS.book);
  await chooseGuardianship();
  await within(existingBlock()).findByRole("button", { name: editor.existing.actions.openDetails });
  return { onOpenDetails };
}

function customDirection(name: string): HTMLElement {
  return within(screen.getByRole("radiogroup", { name: editor.type.directionality })).getByRole(
    "radio",
    { name },
  );
}

function discardPrompt(): Promise<HTMLElement> {
  return screen.findByRole("alertdialog", { name: editor.discard.title });
}

async function enterDetails() {
  await expandDetails();
  await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
}

function existingBlock(): HTMLElement {
  return screen.getByRole("region", { name: editor.existing.title });
}

function existingRetryButton(): HTMLElement {
  return within(existingBlock()).getByRole("button", { name: messages.common.retry });
}

function existingStatus(): HTMLElement {
  return within(existingBlock()).getByRole("status");
}

function familyCycleReply(details?: Record<string, string>): Response {
  return jsonResponse(
    {
      code: "family_cycle_detected",
      ...(details === undefined ? {} : { details }),
      message: "The visible family relationships form an ancestry cycle",
    },
    409,
  );
}

function intensityOption(name: string): HTMLElement {
  return within(screen.getByRole("radiogroup", { name: editor.state.intensity })).getByRole(
    "radio",
    { name },
  );
}

function introducedPosition(role: "spinbutton" | "textbox", name: string): HTMLElement {
  return within(screen.getByRole("group", { name: editor.positions.introduced })).getByRole(role, {
    name,
  });
}

function invalidFieldReply(field: string): Response {
  return jsonResponse({ errorsMessages: [{ field, message: "Invalid value" }] }, 400);
}

function isToastAction(action: ExternalToast["action"]): action is Action {
  return typeof action === "object" && action !== null && "onClick" in action;
}

function lastToastAction(): Action {
  const action = vi.mocked(toast.success).mock.lastCall?.[1]?.action;
  if (!isToastAction(action)) throw new Error("the success toast carries no action");
  return action;
}

function listOptions(): HTMLElement[] {
  return within(screen.getByRole("listbox")).getAllByRole("option");
}

function openExistingButton(): HTMLElement {
  return within(existingBlock()).getByRole("button", { name: editor.existing.actions.openDetails });
}

function ownTypeName(): HTMLElement {
  return combobox(editor.type.customLabel);
}

function ownTypeRoles(name: string): string {
  return rolesOption({ name: GERALT.name, role: name }, { name: CIRI.name });
}

function pickerOptionLabels(category: StandardCategory): string[] {
  const options: readonly PickerOption[] = PICKER_OPTIONS[category];
  return options.map((option) => {
    if (typeof option === "string") return copy.types[option];
    const [roleA, roleB] = option;
    return typePairLabel(copy.types[roleA], copy.types[roleB]);
  });
}

function preview(): HTMLElement {
  return screen.getByRole("region", { name: editor.preview.title });
}

async function scrollListBy(distance: number) {
  const wheel = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: distance });
  await act(async () => {
    screen.getByRole("listbox").dispatchEvent(wheel);
  });
}

async function scrollTypePortion() {
  await scrollListBy(LIST_METRICS.rowHeight * STANDARD_CATALOG.portionRows);
}

function shownTypeCategories(): StandardCategory[] {
  const list = within(typeList());
  return STANDARD_CATALOG.categories.filter(
    (category) => list.queryByRole("group", { name: copy.categories[category] }) !== null,
  );
}

async function startOwnType() {
  await userEvent.click(combobox(editor.type.label));
  await userEvent.click(screen.getByRole("button", { name: editor.type.ownType }));
}

function stubListMetrics(): () => void {
  const originals = LIST_METRICS.properties.map(
    (name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)] as const,
  );
  const scrollTops = new WeakMap<HTMLElement, number>();

  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => LIST_METRICS.clientHeight,
  });
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return (
        within(this).queryAllByRole("option", { hidden: true }).length * LIST_METRICS.rowHeight
      );
    },
  });
  Object.defineProperty(HTMLElement.prototype, "scrollTop", {
    configurable: true,
    get(this: HTMLElement) {
      return scrollTops.get(this) ?? 0;
    },
    set(this: HTMLElement, next: number) {
      scrollTops.set(this, next);
    },
  });

  return () => {
    for (const [name, descriptor] of originals) {
      if (descriptor === undefined) {
        Reflect.deleteProperty(HTMLElement.prototype, name);
        continue;
      }
      Object.defineProperty(HTMLElement.prototype, name, descriptor);
    }
  };
}

async function submitRejectedDraft(): Promise<HTMLElement> {
  await chooseGuardianship();
  await userEvent.click(createButton());
  return screen.findByRole("group", { name: editor.participants.legend });
}

function typedNameOption(name: string): string {
  return editor.customType.useTyped.replace("{name}", name);
}

function typeGroupLabels(category: StandardCategory) {
  const group = within(typeList()).getByRole("group", { name: copy.categories[category] });
  const options = within(group).getAllByRole("option");
  return options.map((option) => option.textContent);
}

function typeList(): HTMLElement {
  return screen.getByRole("listbox", { name: editor.type.results });
}

function typeListPage() {
  return { categories: shownTypeCategories(), rows: listOptions().length };
}

beforeEach(() => {
  installCreateApi();
  respondToCustomTypes(() =>
    jsonResponse(makeCharacterPage([SAVED_CUSTOM_TYPES.symmetric, SAVED_CUSTOM_TYPES.directed])),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipEditorDialog create: book context", () => {
  it("R01 R15 R42 R44 creates one default book state for the fixed page book with unset labels", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    expect(screen.queryByRole("combobox", { name: editor.book.label })).not.toBeInTheDocument();
    expect(screen.getByText(BOOK.title)).toBeInTheDocument();
    await chooseGuardianship();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      {
        allowFamilyCycle: false,
        category: "family",
        customType: null,
        directionality: "directed",
        initialBookStates: [{ ...CREATE_DEFAULT_BOOK_STATE, bookId: BOOK.id }],
        isCanonical: false,
        sourceCharacterId: GERALT.id,
        sourceLabel: null,
        targetCharacterId: CIRI.id,
        targetLabel: null,
        type: "guardian_of",
      },
    ]);
    expect(writeRequests()).toEqual([`POST ${CREATE_API.relationships}`]);
    expect(rosterPaths()).toEqual([`/api/books/${BOOK.id}/characters`]);
  });

  it("R02 R45 keeps the page character fixed and offers the other one only from the book", async () => {
    renderCreate(CREATE_CONTEXTS.characterInBook);

    expect(screen.getByText(editor.participants.focus)).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: editor.participants.source }),
    ).not.toBeInTheDocument();
    await userEvent.click(combobox(editor.participants.target));

    expect(await screen.findByRole("option", { name: endingWith(CIRI.name) })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: endingWith(YENNEFER.name) })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: endingWith(GERALT.name) })).not.toBeInTheDocument();
    expect(rosterPaths()).toEqual([`/api/books/${BOOK.id}/characters`]);
  });

  it("R03 R46 uses the only book of a global character without a book field", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.globalCharacterWithOneBook);

    expect(screen.queryByRole("combobox", { name: editor.book.label })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("dialog", { name: editor.createTitle })).getByText(BOOK.title),
    ).toBeInTheDocument();
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.guardianship);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [expect.objectContaining({ bookId: BOOK.id })],
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
      }),
    ]);
  });

  it("R03 R13 R47 makes a global character with several books pick one before Create", async () => {
    renderCreate(CREATE_CONTEXTS.globalCharacter);

    expect(combobox(editor.book.label)).toHaveTextContent(editor.book.placeholder);
    expect(combobox(editor.participants.target)).toBeDisabled();
    expect(combobox(editor.participants.target)).toHaveAccessibleDescription(
      editor.participants.bookFirst,
    );
    await pickType(CREATE_TYPES.guardianship);
    await userEvent.click(createButton());

    await waitFor(() => expect(combobox(editor.book.label)).toHaveFocus());
    expect(combobox(editor.book.label)).toHaveAccessibleDescription(editor.errors.bookRequired);
    expect(getRequests()).toEqual([]);
    expect(writeRequests()).toEqual([]);
  });

  it("R03 R47 creates exactly one book state for the book the author picked", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.globalCharacter);

    await chooseBook(SECOND_BOOK.title);
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.guardianship);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [expect.objectContaining({ bookId: SECOND_BOOK.id })],
      }),
    ]);
    expect(rosterPaths()).toEqual([`/api/books/${SECOND_BOOK.id}/characters`]);
  });

  it("R14 R48 blocks creating for a global character that is in no book", async () => {
    renderCreate(CREATE_CONTEXTS.globalCharacterWithoutBooks);

    expect(screen.getByText(editor.book.blocked.characterTitle)).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: editor.participants.target }),
    ).not.toBeInTheDocument();
    await userEvent.click(createButton());

    expect(createButton()).toBeDisabled();
    expect(getRequests()).toEqual([]);
    expect(writeRequests()).toEqual([]);
  });

  it("R04 R49 preselects the series context book and offers every series book", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    expect(combobox(editor.book.label)).toHaveTextContent(SECOND_BOOK.title);
    await userEvent.click(combobox(editor.book.label));

    const books = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(books.map((book) => book.textContent)).toEqual([BOOK.title, SECOND_BOOK.title]);
  });

  it("R04 R49 creates for another series book picked in the dialog", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.series);

    await chooseBook(BOOK.title);
    await chooseGuardianship();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [expect.objectContaining({ bookId: BOOK.id })],
      }),
    ]);
  });

  it("R04 R13 R49 asks a series without a context book to pick one before Create", async () => {
    renderCreate(CREATE_CONTEXTS.seriesWithoutContext);

    expect(combobox(editor.book.label)).toHaveTextContent(editor.book.placeholder);
    expect(combobox(editor.participants.source)).toBeDisabled();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(combobox(editor.book.label)).toHaveAccessibleDescription(editor.errors.bookRequired),
    );
    expect(writeRequests()).toEqual([]);
  });

  it("R50 blocks creating in a series without books", async () => {
    renderCreate(CREATE_CONTEXTS.seriesWithoutBooks);

    expect(screen.getByText(editor.book.blocked.seriesTitle)).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: editor.participants.source }),
    ).not.toBeInTheDocument();
    await userEvent.click(createButton());

    expect(createButton()).toBeDisabled();
    expect(writeRequests()).toEqual([]);
  });

  it("T7 offers to show the whole clamped book title, collapsed at first", async () => {
    onTestFinished(stubTextMetrics({ clientHeight: 40, scrollHeight: 120 }));
    renderCreate(CREATE_CONTEXTS.book);

    const toggle = await screen.findByRole("button", { name: editor.book.showFullTitle });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(BOOK.title)).toBeInTheDocument();
  });

  it("T7 expands the clamped book title under the same control and keeps the text", async () => {
    onTestFinished(stubTextMetrics({ clientHeight: 40, scrollHeight: 120 }));
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(await screen.findByRole("button", { name: editor.book.showFullTitle }));

    expect(screen.getByRole("button", { name: editor.book.showFullTitle })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByText(BOOK.title)).toBeInTheDocument();
  });

  it("T7 shows the book title without a toggle when it fits", () => {
    onTestFinished(stubTextMetrics({ clientHeight: 40, scrollHeight: 40 }));
    renderCreate(CREATE_CONTEXTS.book);

    expect(screen.getByText(BOOK.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.book.showFullTitle }),
    ).not.toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog create: participants", () => {
  it("R44 R51 browses participants only in the selected book, 20 at a time by name", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await pickParticipant({ name: GERALT.name, slot: editor.participants.source });

    expect(rosterPaths()).toEqual([`/api/books/${SECOND_BOOK.id}/characters`]);
    expect(getRequests().map((url) => Object.fromEntries(url.searchParams))).toContainEqual({
      pageNumber: "1",
      pageSize: "20",
      sort: "name",
    });
  });

  it("R52 explains that one letter is too short instead of searching", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.participants.source));
    await screen.findByRole("option", { name: endingWith(CIRI.name) });
    await userEvent.type(combobox(editor.picker.search), CIRI.name.charAt(0));

    expect(await screen.findByText(editor.picker.hint)).toHaveRole("status");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(screen.queryByText(editor.picker.empty)).not.toBeInTheDocument();
  });

  it("R32 reports a failed character search in a status with a Retry option, not an alert", async () => {
    queueRosterReplies(jsonResponse(SERVER_REPLIES.serverError, 500));
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.participants.source));

    expect(await screen.findByText(editor.picker.error)).toHaveRole("status");
    const results = screen.getByRole("listbox", { name: editor.picker.results });
    expect(
      within(results).getByRole("option", { name: messages.common.retry }),
    ).toBeInTheDocument();
    expect(within(results).queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.common.retry })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("R12 does not offer the character already chosen on the other side", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await pickParticipant({ name: CIRI.name, slot: editor.participants.source });
    await userEvent.click(combobox(editor.participants.target));

    expect(
      await screen.findByRole("option", { name: endingWith(GERALT.name) }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: endingWith(CIRI.name) })).not.toBeInTheDocument();
  });

  it("P07 offers no swap while one side is the page character", async () => {
    renderCreate(CREATE_CONTEXTS.characterInBook);

    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.guardianship);

    expect(screen.getByRole("radio", { name: ROLE_TEXT.geraltGuardsCiri })).toBeChecked();
    expect(
      screen.queryByRole("button", { name: editor.participants.swap }),
    ).not.toBeInTheDocument();
  });

  it("R11 swaps two free characters on screen and keeps the saved endpoints", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(screen.getByRole("button", { name: editor.participants.swap }));

    expect(combobox(editor.participants.source)).toHaveTextContent(CIRI.name);
    expect(combobox(editor.participants.target)).toHaveTextContent(GERALT.name);
    expect(
      screen.getByRole("radio", { name: ROLE_TEXT.geraltGuardsCiriListedFromCiri }),
    ).toBeChecked();
    expect(preview()).toHaveTextContent(ROLE_TEXT.geraltGuardsCiriListedFromCiri);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        sourceCharacterId: GERALT.id,
        sourceLabel: null,
        targetCharacterId: CIRI.id,
        targetLabel: null,
        type: "guardian_of",
      }),
    ]);
  });

  it("T7 keeps the page character preselected and fixed in the first slot", () => {
    renderCreate(CREATE_CONTEXTS.characterInBook);

    const participants = screen.getByRole("group", { name: editor.participants.legend });
    expect(within(participants).getByText(GERALT.name)).toBeInTheDocument();
    expect(within(participants).getByText(editor.participants.focus)).toBeInTheDocument();
    expect(
      within(participants).queryByRole("combobox", { name: editor.participants.source }),
    ).not.toBeInTheDocument();
  });

  it("T7 offers the second character with its avatar and qualifier", async () => {
    queueRosterReplies(
      jsonResponse(
        makeCharacterPage([
          { ...makeRosterCharacter(QUALIFIED_CIRI), avatar: makeRelationshipAvatar() },
        ]),
      ),
    );
    renderCreate(CREATE_CONTEXTS.characterInBook);

    await userEvent.click(combobox(editor.participants.target));
    const ciri = await screen.findByRole("option", {
      name: (accessibleName) => accessibleName.endsWith(QUALIFIED_CIRI.name),
    });

    expect(await within(ciri).findByRole("presentation")).toHaveAttribute(
      "src",
      RELATIONSHIP_FIXTURE.avatarUrl,
    );
    expect(within(ciri).getByText(QUALIFIED_CIRI.qualifier)).toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog create: picker lists", () => {
  let restoreListMetrics: () => void = () => undefined;

  beforeEach(() => {
    restoreListMetrics = stubListMetrics();
  });

  afterEach(() => {
    restoreListMetrics();
  });

  it("R05 R35 opens with eight category chips, the first 12 types and the own type action", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.type.label));

    const chips = within(
      screen.getByRole("radiogroup", { name: editor.type.category }),
    ).getAllByRole("radio");
    expect(chips.map((chip) => chip.textContent)).toEqual([
      editor.type.allCategories,
      copy.categories.family,
      copy.categories.romantic,
      copy.categories.social,
      copy.categories.conflict,
      copy.categories.mentorship,
      copy.categories.hierarchy,
      copy.categories.supernatural,
    ]);
    expect(listOptions()).toHaveLength(12);
    expect(
      within(screen.getByRole("listbox")).queryByText(copy.directionality.directed),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: editor.type.ownType })).toBeInTheDocument();
  });

  it("R36 E1.2 shows 12 more options at each list end until all 52 catalog options, without a request", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.type.label));
    const pages = [typeListPage()];
    await scrollTypePortion();
    pages.push(typeListPage());
    await scrollTypePortion();
    pages.push(typeListPage());
    await scrollTypePortion();
    pages.push(typeListPage());
    await scrollTypePortion();
    pages.push(typeListPage());

    expect(pages).toEqual([
      { categories: ["family"], rows: 12 },
      { categories: ["family", "romantic", "social"], rows: 24 },
      { categories: ["family", "romantic", "social", "conflict", "mentorship"], rows: 36 },
      { categories: STANDARD_CATALOG.categories, rows: 48 },
      { categories: STANDARD_CATALOG.categories, rows: 52 },
    ]);
    expect(listOptions().map((option) => option.textContent)).toEqual(
      STANDARD_CATALOG.categories.flatMap(pickerOptionLabels),
    );
    expect(STANDARD_CATALOG.categories.map(typeGroupLabels)).toEqual(
      STANDARD_CATALOG.categories.map(pickerOptionLabels),
    );
    expect(getRequests().filter((url) => url.pathname !== CREATE_API.customTypes)).toEqual([]);
    expect(writeRequests()).toEqual([]);
  });

  it("R37 finds the last catalog type by search and puts the category back to All", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.type.label));
    const categories = screen.getByRole("radiogroup", { name: editor.type.category });
    await userEvent.click(
      within(categories).getByRole("radio", { name: copy.categories.romantic }),
    );
    await userEvent.type(screen.getByPlaceholderText(editor.type.search), copy.types.clone_of);

    expect(
      within(categories).getByRole("radio", { name: editor.type.allCategories }),
    ).toBeChecked();
    expect(listOptions().map((option) => option.textContent)).toEqual([copy.types.clone_of]);
  });

  it("E1.2 lists an inverse pair as one option and finds it by the second role", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.type.label));
    await userEvent.type(screen.getByPlaceholderText(editor.type.search), copy.types.ward_of);

    expect(listOptions().map((option) => option.textContent)).toEqual([
      CREATE_TYPES.guardianship.option,
    ]);
  });

  it("R05 R38 restarts the list for a new category and keeps the chosen type", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await pickType(CREATE_TYPES.guardianship);
    await userEvent.click(combobox(editor.type.label));
    await scrollListBy(LIST_METRICS.clientHeight);
    expect(listOptions()).toHaveLength(24);
    await userEvent.click(
      within(screen.getByRole("radiogroup", { name: editor.type.category })).getByRole("radio", {
        name: copy.categories.family,
      }),
    );

    expect(listOptions()).toHaveLength(12);
    expect(screen.getByRole("listbox").scrollTop).toBe(0);
    await userEvent.keyboard("{Escape}");
    expect(combobox(editor.type.label)).toHaveTextContent(CREATE_TYPES.guardianship.option);
  });

  it("R39 shows the empty state and keeps the own type action when nothing matches", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.type.label));
    await userEvent.type(screen.getByPlaceholderText(editor.type.search), "zzz");

    expect(await screen.findByText(editor.type.empty)).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: editor.type.ownType })).toBeEnabled();
  });

  it("T04 R52 scrolls the participant list back to the top for a server search", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.participants.source));
    await screen.findByRole("option", { name: endingWith(CIRI.name) });
    await scrollListBy(LIST_METRICS.rowHeight);
    expect(screen.getByRole("listbox", { name: editor.picker.results }).scrollTop).toBe(
      LIST_METRICS.rowHeight,
    );
    await userEvent.type(combobox(editor.picker.search), "Ці");

    expect(screen.getByRole("listbox", { name: editor.picker.results }).scrollTop).toBe(0);
    await waitFor(() =>
      expect(getRequests().map((url) => url.searchParams.get("search"))).toContain("Ці"),
    );
    expect(rosterPaths()).toEqual([`/api/books/${BOOK.id}/characters`]);
  });
});

describe("RelationshipEditorDialog create: own type", () => {
  it("R09 P09 T15 accepts a one letter own type and sends it as a custom symmetric type", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await startOwnType();
    expect(customDirection(editor.customType.symmetric)).toBeChecked();
    expect(
      screen.queryByRole("radiogroup", { name: editor.orientation.rolesLegend }),
    ).not.toBeInTheDocument();
    await userEvent.type(ownTypeName(), "Б");
    expect(ownTypeName()).toHaveAccessibleDescription(editor.customType.searchHint);
    expect(ownTypeName()).toHaveAttribute("aria-invalid", "false");
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        category: "custom",
        customType: "Б",
        directionality: "symmetric",
        type: "custom",
      }),
    ]);
    expect(writeRequests()).toEqual([`POST ${CREATE_API.relationships}`]);
    expect(getRequests().some((url) => url.searchParams.has("q"))).toBe(false);
  });

  it("R09 P10 fills an own type from the saved ones and sends a changed direction", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await startOwnType();
    await userEvent.click(ownTypeName());
    const suggestions = await screen.findByRole("listbox", {
      name: editor.customType.suggestions,
    });
    const directedSuggestion = await within(suggestions).findByRole("option", {
      name: new RegExp(`^${SAVED_CUSTOM_TYPES.directed.name}`),
    });
    expect(within(directedSuggestion).getByText(copy.directionality.directed)).toBeInTheDocument();
    await userEvent.click(directedSuggestion);
    expect(ownTypeName()).toHaveValue(SAVED_CUSTOM_TYPES.directed.name);
    expect(ownTypeName()).toHaveFocus();
    expect(customDirection(editor.customType.directed)).toBeChecked();
    expect(
      screen.getByRole("radio", { name: ownTypeRoles(SAVED_CUSTOM_TYPES.directed.name) }),
    ).toBeChecked();
    await userEvent.click(customDirection(editor.customType.symmetric));
    expect(
      screen.queryByRole("radiogroup", { name: editor.orientation.rolesLegend }),
    ).not.toBeInTheDocument();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        category: "custom",
        customType: SAVED_CUSTOM_TYPES.directed.name,
        directionality: "symmetric",
        type: "custom",
      }),
    ]);
    expect(writeRequests()).toEqual([`POST ${CREATE_API.relationships}`]);
  });

  it("T15 P09 sends a new directed own type even when the saved ones fail to load", async () => {
    respondToCustomTypes(() => jsonResponse(SERVER_REPLIES.serverError, 500));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await startOwnType();
    await userEvent.click(ownTypeName());
    expect(await screen.findByText(editor.customType.error)).toHaveRole("status");
    await userEvent.type(ownTypeName(), SAVED_CUSTOM_TYPES.symmetric.name);
    await userEvent.click(customDirection(editor.customType.directed));
    expect(
      screen.getByRole("radio", { name: ownTypeRoles(SAVED_CUSTOM_TYPES.symmetric.name) }),
    ).toBeChecked();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        customType: SAVED_CUSTOM_TYPES.symmetric.name,
        directionality: "directed",
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
        type: "custom",
      }),
    ]);
  });

  it("R10 P11 sends a catalog type picked after an own type without the own name", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await startOwnType();
    await userEvent.type(ownTypeName(), SAVED_CUSTOM_TYPES.symmetric.name);
    await pickType(CREATE_TYPES.friendship);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        category: "social",
        customType: null,
        directionality: "symmetric",
        type: "friend_of",
      }),
    ]);
  });

  it("T11 P11 brings the own type draft back after a catalog type was picked", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await startOwnType();
    await userEvent.type(ownTypeName(), SAVED_CUSTOM_TYPES.symmetric.name);
    await pickType(CREATE_TYPES.friendship);
    expect(
      screen.queryByRole("combobox", { name: editor.type.customLabel }),
    ).not.toBeInTheDocument();
    await startOwnType();

    expect(ownTypeName()).toHaveValue(SAVED_CUSTOM_TYPES.symmetric.name);
  });

  it("R13 asks for the own type name before Create", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await startOwnType();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(ownTypeName()).toHaveAccessibleDescription(editor.errors.customTypeRequired),
    );
    expect(writeRequests()).toEqual([]);
  });

  it("R09 keeps the own type suggestions closed on focus until the author clicks the name", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await startOwnType();
    await waitFor(() => expect(ownTypeName()).toHaveFocus());
    expect(ownTypeName()).toHaveAttribute("aria-expanded", "false");
    expect(ownTypeName()).not.toHaveAttribute("aria-controls");
    expect(ownTypeName()).toHaveAttribute("aria-required", "true");
    expect(
      screen.queryByRole("listbox", { name: editor.customType.suggestions }),
    ).not.toBeInTheDocument();
    expect(getRequests()).toEqual([]);
    await userEvent.click(ownTypeName());

    const suggestions = await screen.findByRole("listbox", {
      name: editor.customType.suggestions,
    });
    expect(ownTypeName()).toHaveAttribute("aria-expanded", "true");
    expect(ownTypeName()).toHaveAttribute("aria-controls", suggestions.id);
  });

  it("R09 P10 offers the exact saved match first and picks it with Enter in its own direction", async () => {
    const typed = SAVED_CUSTOM_TYPES.directed.name.toLocaleLowerCase();
    renderCreate(CREATE_CONTEXTS.book);

    await startOwnType();
    await userEvent.type(ownTypeName(), typed);
    const exactMatch = await screen.findByRole("option", {
      name: new RegExp(`^${SAVED_CUSTOM_TYPES.directed.name}`),
      selected: true,
    });
    expect(listOptions()[0]).toBe(exactMatch);
    expect(screen.queryByRole("option", { name: typedNameOption(typed) })).not.toBeInTheDocument();
    await userEvent.keyboard("{Enter}");

    expect(ownTypeName()).toHaveValue(SAVED_CUSTOM_TYPES.directed.name);
    expect(customDirection(editor.customType.directed)).toBeChecked();
    expect(ownTypeName()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("RelationshipEditorDialog create: direction and preview", () => {
  it("P08 shows only the placeholder until both characters and a type are chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
    await pickType(CREATE_TYPES.guardianship);

    expect(preview()).toHaveTextContent(editor.preview.placeholder);
    expect(preview()).not.toHaveTextContent(GERALT.name);
    expect(
      screen.queryByRole("radiogroup", { name: editor.orientation.rolesLegend }),
    ).not.toBeInTheDocument();
  });

  it("R07 E1.3 offers both role assignments with the names in a stable order and previews the chosen one", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();

    const roles = screen.getByRole("radiogroup", { name: editor.orientation.rolesLegend });
    expect(roles).toHaveAccessibleDescription(editor.orientation.rolesHint);
    expect(within(roles).getAllByRole("radio")).toHaveLength(2);
    expect(within(roles).getByRole("radio", { name: ROLE_TEXT.geraltGuardsCiri })).toBeChecked();
    expect(
      within(roles).getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }),
    ).not.toBeChecked();
    expect(preview()).toHaveTextContent(ROLE_TEXT.geraltGuardsCiri);
  });

  it("R08 previews and sends the reversed endpoints with the same type", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }));
    expect(preview()).toHaveTextContent(ROLE_TEXT.ciriGuardsGeralt);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        sourceCharacterId: CIRI.id,
        targetCharacterId: GERALT.id,
        type: "guardian_of",
      }),
    ]);
  });

  it("R06 E1.3 states the roles of a symmetric type once and previews the same statement", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.friendship);
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    const roles = screen.getByRole("group", { name: editor.orientation.rolesLegend });
    expect(roles).toHaveTextContent(ROLE_TEXT.geraltFriend);
    expect(roles).toHaveTextContent(ROLE_TEXT.ciriFriend);
    expect(preview()).toHaveTextContent(ROLE_TEXT.friends);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        category: "social",
        directionality: "symmetric",
        type: "friend_of",
      }),
    ]);
  });

  it("P11 puts a reversed direction back to forward when another type is chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }));
    await pickType(CREATE_TYPES.mentorship);

    expect(screen.getByRole("radio", { name: ROLE_TEXT.geraltMentorsCiri })).toBeChecked();
  });

  it("P07 R08 lets the page character become the target while it stays fixed", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.characterInBook);

    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.guardianship);
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }));
    expect(screen.getByText(editor.participants.focus)).toBeInTheDocument();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({ sourceCharacterId: CIRI.id, targetCharacterId: GERALT.id }),
    ]);
  });

  it("R41 shows no roles and no canonical toggle while creating", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await expandDetails();

    expect(screen.queryByText(editor.labels.toggle)).not.toBeInTheDocument();
    expect(screen.queryByText(editor.type.canonical)).not.toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog create: changing the book", () => {
  it("R16 R54 asks before dropping the book details and changes nothing while asking", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await enterDetails();
    await chooseBook(BOOK.title);

    expect(
      await screen.findByRole("alertdialog", { name: editor.book.changeConfirm.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { hidden: true, name: editor.book.label }),
    ).toHaveTextContent(SECOND_BOOK.title);
    expect(
      screen.getByRole("combobox", { hidden: true, name: editor.participants.source }),
    ).toHaveTextContent(GERALT.name);
    expect(
      screen.getByRole("combobox", { hidden: true, name: editor.participants.target }),
    ).toHaveTextContent(CIRI.name);
  });

  it("R16 R54 keeps the whole draft when the author keeps the current book", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await enterDetails();
    await chooseBook(BOOK.title);
    await userEvent.click(
      await screen.findByRole("button", { name: editor.book.changeConfirm.cancel }),
    );

    expect(combobox(editor.book.label)).toHaveTextContent(SECOND_BOOK.title);
    expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name);
    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
  });

  it("R53 clears the free characters, keeps the type and restarts the direction on confirm", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }));
    await enterDetails();
    await chooseBook(BOOK.title);
    await userEvent.click(
      await screen.findByRole("button", { name: editor.book.changeConfirm.confirm }),
    );

    expect(combobox(editor.book.label)).toHaveTextContent(BOOK.title);
    expect(combobox(editor.participants.source)).toHaveTextContent(editor.picker.placeholder);
    expect(combobox(editor.participants.target)).toHaveTextContent(editor.picker.placeholder);
    expect(combobox(editor.type.label)).toHaveTextContent(CREATE_TYPES.guardianship.option);
    expect(preview()).toHaveTextContent(editor.preview.placeholder);
    await chooseBothParticipants();
    expect(screen.getByRole("radio", { name: ROLE_TEXT.geraltGuardsCiri })).toBeChecked();
    expect(rosterPaths()).toEqual([
      `/api/books/${SECOND_BOOK.id}/characters`,
      `/api/books/${BOOK.id}/characters`,
    ]);
  });

  it("R16 R53 starts the new book with default details and collapsed sections", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await enterDetails();
    await userEvent.click(spoilersTrigger());
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.type }));
    await chooseBook(BOOK.title);
    await userEvent.click(
      await screen.findByRole("button", { name: editor.book.changeConfirm.confirm }),
    );
    await chooseBothParticipants();

    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "false");
    await expandDetails();
    expect(descriptionField()).toHaveValue("");
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(spoilersTrigger()).toHaveTextContent(editor.spoilers.summaryNone);
  });

  it("R16 P1-3 switches the book straight away once the details are back to defaults", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await expandDetails();
    await userEvent.click(spoilersTrigger());
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.type }));
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.type }));
    await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
    await userEvent.clear(descriptionField());
    await chooseBook(BOOK.title);

    await waitFor(() => expect(combobox(editor.book.label)).toHaveTextContent(BOOK.title));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(combobox(editor.participants.source)).toHaveTextContent(editor.picker.placeholder);
  });

  it("R53 keeps the page character when a global character's book changes", async () => {
    renderCreate(CREATE_CONTEXTS.globalCharacter);

    await chooseBook(BOOK.title);
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await chooseBook(SECOND_BOOK.title);

    expect(screen.getByText(editor.participants.focus)).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: editor.participants.source }),
    ).not.toBeInTheDocument();
    expect(combobox(editor.participants.target)).toHaveTextContent(editor.picker.placeholder);
  });

  it.each([
    { answer: editor.book.changeConfirm.cancel },
    { answer: editor.book.changeConfirm.confirm },
  ])("R16 R54 puts focus back on the book choice after «$answer»", async ({ answer }) => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await enterDetails();
    await chooseBook(BOOK.title);
    await userEvent.click(await screen.findByRole("button", { name: answer }));

    await waitFor(() => expect(combobox(editor.book.label)).toHaveFocus());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog create: save errors", () => {
  it("R13 asks for both characters and a type before sending", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(createButton());

    await waitFor(() => expect(combobox(editor.participants.source)).toHaveFocus());
    expect(combobox(editor.participants.source)).toHaveAccessibleDescription(
      editor.errors.participantRequired,
    );
    expect(combobox(editor.participants.target)).toHaveAccessibleDescription(
      editor.errors.participantRequired,
    );
    expect(combobox(editor.type.label)).toHaveAccessibleDescription(editor.errors.typeRequired);
    expect(writeRequests()).toEqual([]);
  });

  it("S08 R55 brings an invalid book context back to the pair", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.bookContextInvalid, 422));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    const pair = await submitRejectedDraft();

    const pairError = await within(pair).findByRole("alert");
    await waitFor(() => expect(pairError).toHaveFocus());
    expect(pairError).toHaveTextContent(editor.errors.bookContextInvalid);
    expect(pair).toHaveAccessibleDescription(editor.errors.bookContextInvalid);
    expect(combobox(editor.participants.source)).toHaveTextContent(GERALT.name);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("S08 R55 keeps the series book valid and brings its rejection back to the pair", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.bookContextInvalid, 422));
    renderCreate(CREATE_CONTEXTS.series);

    const pair = await submitRejectedDraft();

    const pairError = await within(pair).findByRole("alert");
    await waitFor(() => expect(pairError).toHaveFocus());
    expect(pairError).toHaveTextContent(editor.errors.bookContextInvalid);
    expect(combobox(editor.book.label)).toHaveTextContent(SECOND_BOOK.title);
    expect(combobox(editor.book.label)).toHaveAttribute("aria-invalid", "false");
    expect(combobox(editor.book.label)).not.toHaveAccessibleDescription();
  });

  it("R12 S08 brings a self-reference rejected by the server back to the pair", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.selfReference, 400));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    const pair = await submitRejectedDraft();

    const pairError = await within(pair).findByRole("alert");
    await waitFor(() => expect(pairError).toHaveFocus());
    expect(pairError).toHaveTextContent(editor.errors.selfReference);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("S08 clears the pair error once the author picks another character", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.bookContextInvalid, 422));
    renderCreate(CREATE_CONTEXTS.book);

    const pair = await submitRejectedDraft();
    await within(pair).findByRole("alert");
    await pickParticipant({ name: YENNEFER.name, slot: editor.participants.target });

    expect(within(pair).queryByRole("alert")).not.toBeInTheDocument();
    expect(pair).not.toHaveAccessibleDescription();
  });

  it("R11 S08 clears the pair error once the author swaps the characters", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.bookContextInvalid, 422));
    renderCreate(CREATE_CONTEXTS.book);

    const pair = await submitRejectedDraft();
    await within(pair).findByRole("alert");
    await userEvent.click(screen.getByRole("button", { name: editor.participants.swap }));

    expect(within(pair).queryByRole("alert")).not.toBeInTheDocument();
    expect(pair).not.toHaveAccessibleDescription();
  });

  it("P13 marks the visible second card when the server rejects the reversed source", async () => {
    queueCreateReplies(
      jsonResponse(
        { errorsMessages: [{ field: "sourceCharacterId", message: "Not in this book" }] },
        400,
      ),
    );
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }));
    await userEvent.click(createButton());

    const secondCard = await screen.findByRole("combobox", { name: editor.participants.target });
    await waitFor(() => expect(secondCard).toHaveFocus());
    expect(secondCard).toHaveAccessibleDescription(editor.errors.invalidValue);
    expect(combobox(editor.participants.source)).toHaveAttribute("aria-invalid", "false");
  });

  it("R25 R57 returns to the type with the edit hint and keeps the draft", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.duplicate, 409));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await enterDetails();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(combobox(editor.type.label)).toHaveAccessibleDescription(
        editor.errors.duplicateCreate,
      ),
    );
    expect(combobox(editor.type.label)).toHaveTextContent(CREATE_TYPES.guardianship.option);
    expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name);
    expect(createBodies()).toHaveLength(1);
    await waitFor(() => expect(pairRequests()).toHaveLength(2));
    expect(onClose).not.toHaveBeenCalled();
    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
  });

  it("R26 P14 re-sends with the family cycle allowed once the author confirms the warning", async () => {
    queueCreateReplies(familyCycleReply({ severity: "warning" }));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());
    await userEvent.click(await screen.findByRole("button", { name: editor.familyCycle.confirm }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(createBodies()).toEqual([
      expect.objectContaining({ allowFamilyCycle: false }),
      expect.objectContaining({ allowFamilyCycle: true }),
    ]);
  });

  it.each(BLOCKING_FAMILY_CYCLES)(
    "R26 blocks the save with no override when the server reports $reason",
    async ({ details }) => {
      queueCreateReplies(familyCycleReply(details));
      const { onClose } = renderCreate(CREATE_CONTEXTS.book);

      await chooseGuardianship();
      await userEvent.click(createButton());

      expect(await screen.findByText(editor.familyCycle.blockedTitle)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: editor.familyCycle.confirm }),
      ).not.toBeInTheDocument();
      expect(createBodies()).toHaveLength(1);
      expect(onClose).not.toHaveBeenCalled();
    },
  );

  it("P14 keeps the family warning after a pure swap of the two cards", async () => {
    queueCreateReplies(familyCycleReply({ severity: "warning" }));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());
    await screen.findByRole("button", { name: editor.familyCycle.confirm });
    await userEvent.click(screen.getByRole("button", { name: editor.participants.swap }));
    await userEvent.click(screen.getByRole("button", { name: editor.familyCycle.confirm }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(createBodies()).toEqual([
      expect.objectContaining({
        allowFamilyCycle: false,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
      }),
      expect.objectContaining({
        allowFamilyCycle: true,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
      }),
    ]);
  });

  it("R26 P14 drops the warning and its approval after the direction goes there and back", async () => {
    queueCreateReplies(familyCycleReply({ severity: "warning" }));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());
    await screen.findByRole("button", { name: editor.familyCycle.confirm });
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }));
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.geraltGuardsCiri }));

    expect(
      screen.queryByRole("button", { name: editor.familyCycle.confirm }),
    ).not.toBeInTheDocument();
    await submitAndWaitForClose(onClose);
    expect(createBodies()).toEqual([
      expect.objectContaining({ allowFamilyCycle: false }),
      expect.objectContaining({
        allowFamilyCycle: false,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
      }),
    ]);
  });

  it("R27 keeps everything entered when the save fails", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.serverError, 500));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await enterDetails();
    await userEvent.click(createButton());
    await waitFor(() => expect(createBodies()).toHaveLength(1));
    await waitFor(() => expect(createButton()).toBeEnabled());

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
    expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name);
    expect(toast.error).toHaveBeenCalledWith(copy.toast.createError);
    expect(screen.getByRole("dialog", { name: editor.createTitle })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("R27 R42 sends the same relationship again when the author retries a failed save", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.serverError, 500));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await enterDetails();
    await userEvent.click(createButton());
    await waitFor(() => expect(createBodies()).toHaveLength(1));
    await waitFor(() => expect(createButton()).toBeEnabled());
    await submitAndWaitForClose(onClose);

    const [failed, retried] = createBodies();
    expect(retried).toEqual(failed);
  });

  it("R30 sends a single POST while the save is pending", async () => {
    let finishSave: (response: Response) => void = () => undefined;
    queueCreateReplies(
      new Promise<Response>((resolve) => {
        finishSave = resolve;
      }),
    );
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());
    await waitFor(() => expect(createButton()).toHaveAttribute("aria-busy", "true"));
    expect(createButton()).toBeDisabled();
    await userEvent.click(createButton());
    finishSave(jsonResponse(makeEditableRelationship(), 201));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(createBodies()).toHaveLength(1);
  });

  it("R30 sends a single POST when the author double-clicks Create", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.dblClick(createButton());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(createBodies()).toHaveLength(1);
  });
});

describe("RelationshipEditorDialog create: keyboard", () => {
  it("R32 picks a type with the keyboard alone", async () => {
    renderCreate(CREATE_CONTEXTS.characterInBook);

    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await waitFor(() => expect(combobox(editor.participants.target)).toHaveFocus());
    await userEvent.tab();
    expect(combobox(editor.type.label)).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(combobox(editor.type.search)).toHaveFocus());
    await userEvent.keyboard(TYPED_TEXT.typeSearch);
    await screen.findByRole("option", { name: copy.types.ex_spouse_of, selected: true });
    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("option", { name: copy.types.ex_partner_of, selected: true });
    await userEvent.keyboard("{Enter}");

    expect(combobox(editor.type.label)).toHaveTextContent(copy.types.ex_partner_of);
    expect(screen.queryByRole("listbox", { name: editor.type.results })).not.toBeInTheDocument();
    await waitFor(() => expect(combobox(editor.type.label)).toHaveFocus());
  });

  it("R32 opens the own type suggestions with ArrowDown and applies the typed name with Enter", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await startOwnType();
    await waitFor(() => expect(ownTypeName()).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("listbox", { name: editor.customType.suggestions });
    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("listbox", { name: editor.customType.suggestions }),
    ).not.toBeInTheDocument();
    await userEvent.keyboard(TYPED_TEXT.ownType.typed);
    await screen.findByRole("option", { name: typedNameOption(TYPED_TEXT.ownType.collapsed) });
    await userEvent.keyboard("{Escape}");
    expect(ownTypeName()).toHaveAttribute("aria-expanded", "false");
    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("option", {
      name: typedNameOption(TYPED_TEXT.ownType.collapsed),
      selected: true,
    });
    await userEvent.keyboard("{Enter}");

    expect(ownTypeName()).toHaveValue(TYPED_TEXT.ownType.collapsed);
    expect(ownTypeName()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("dialog", { name: editor.createTitle })).toBeInTheDocument();
    expect(writeRequests()).toEqual([]);
  });

  it("R32 re-sends a failed character search with Enter on the highlighted Retry option", async () => {
    queueRosterReplies(jsonResponse(SERVER_REPLIES.serverError, 500));
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(combobox(editor.participants.source));
    await screen.findByRole("option", { name: messages.common.retry, selected: true });
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("option", { name: endingWith(CIRI.name) })).toBeInTheDocument();
    expect(
      getRequests().filter((url) => url.pathname === `/api/books/${BOOK.id}/characters`),
    ).toHaveLength(2);
  });

  it.each([
    { section: editor.positions.section, trigger: positionsTrigger },
    { section: editor.spoilers.section, trigger: spoilersTrigger },
  ])("R32 opens and closes «$section» with Enter and Space", async ({ trigger }) => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await expandDetails();
    await act(async () => {
      trigger().focus();
    });
    await userEvent.keyboard("{Enter}");
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard(" ");

    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("RelationshipEditorDialog create: book details section", () => {
  it("E2.1 starts with the details for the book collapsed under a hint", () => {
    renderCreate(CREATE_CONTEXTS.book);

    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(detailsTrigger()).toHaveAccessibleName(new RegExp(editor.details.hint));
  });

  it("E2.1 keeps the details entered before the section was collapsed and sends them", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await enterDetails();
    await userEvent.click(intensityOption(copy.intensities.high));
    await userEvent.click(spoilersTrigger());
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.type }));
    await userEvent.click(detailsTrigger());
    await waitFor(() => expect(detailsTrigger()).toHaveAttribute("aria-expanded", "false"));
    await expandDetails();

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
    expect(intensityOption(copy.intensities.high)).toBeChecked();
    expect(screen.getByRole("switch", { name: editor.spoilers.type })).toBeChecked();
    await submitAndWaitForClose(onClose);
    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [
          {
            ...CREATE_DEFAULT_BOOK_STATE,
            bookId: BOOK.id,
            description: CREATE_DESCRIPTION,
            intensity: "high",
            isTypeSpoiler: true,
          },
        ],
      }),
    ]);
  });

  it("E2.1 R32 opens the details and positions and focuses a page the server rejected", async () => {
    queueCreateReplies(invalidFieldReply("initialBookStates.0.introducedPage"));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(introducedPosition("spinbutton", editor.positions.page)).toHaveFocus(),
    );
    expect(introducedPosition("spinbutton", editor.positions.page)).toHaveAccessibleDescription(
      editor.errors.invalidValue,
    );
    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
  });

  it("E2.1 R32 opens the collapsed details and focuses an audio position the form rejects", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await expandDetails();
    await userEvent.click(positionsTrigger());
    await userEvent.type(introducedPosition("textbox", editor.positions.audio), "abc");
    await userEvent.click(detailsTrigger());
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(introducedPosition("textbox", editor.positions.audio)).toHaveFocus(),
    );
    expect(introducedPosition("textbox", editor.positions.audio)).toHaveAccessibleDescription(
      editor.errors.audioInvalid,
    );
    expect(writeRequests()).toEqual([]);
  });

  it("E2.1 R32 opens the details and focuses the status the server rejected", async () => {
    queueCreateReplies(invalidFieldReply("initialBookStates.0.status"));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());

    const status = await screen.findByRole("radiogroup", { name: editor.state.status });
    await waitFor(() =>
      expect(within(status).getByRole("radio", { name: copy.statuses.active })).toHaveFocus(),
    );
    expect(screen.getByText(editor.errors.invalidValue)).toBeInTheDocument();
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("RelationshipEditorDialog create: existing relationships of the pair", () => {
  it("E2.2 asks for the pair's relationships in the global view once both characters are chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
    expect(pairRequests()).toEqual([]);
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });

    const existing = await screen.findByRole("region", { name: editor.existing.title });
    expect(await within(existing).findByText(editor.existing.empty)).toBeInTheDocument();
    expect(pairRequests().map((url) => Object.fromEntries(url.searchParams))).toEqual([
      {
        otherCharacterId: CIRI.id,
        pageNumber: "1",
        pageSize: "100",
        scope: "character",
        scopeId: GERALT.id,
      },
    ]);
  });

  it("E2.2 ignores a late answer for a character the author already replaced", async () => {
    let answerForCiri: (response: Response) => void = () => undefined;
    queuePairReplies(
      new Promise<Response>((resolve) => {
        answerForCiri = resolve;
      }),
    );
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickParticipant({ name: YENNEFER.name, slot: editor.participants.target });
    expect(await within(existingBlock()).findByText(editor.existing.empty)).toBeInTheDocument();
    answerForCiri(jsonResponse(makeRelationshipPage([makeRelationshipListItem()])));
    await pickType(CREATE_TYPES.guardianship);

    expect(within(existingBlock()).getByText(editor.existing.empty)).toBeInTheDocument();
    expect(within(existingBlock()).queryByText(copy.types.guardian_of)).not.toBeInTheDocument();
    expect(pairRequests().map((url) => url.searchParams.get("otherCharacterId"))).toEqual([
      CIRI.id,
      YENNEFER.id,
    ]);
  });

  it("E2.2 marks an inverse type with swapped sides as the same relationship and opens it", async () => {
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({
              id: EXISTING_IDS.ward,
              source: makeRelationshipParticipant({ id: CIRI.id, name: CIRI.name }),
              target: makeRelationshipParticipant({ id: GERALT.id, name: GERALT.name }),
              type: "ward_of",
            }),
          }),
        ]),
      ),
    );
    const { onOpenDetails } = await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();

    expect(await within(existingBlock()).findByText(editor.existing.match)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.existing.actions.addBookDetails }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(existingBlock()).getByRole("button", { name: editor.existing.actions.openDetails }),
    );

    await waitFor(() =>
      expect(onOpenDetails).toHaveBeenCalledWith({
        bookId: BOOK.id,
        relationshipId: EXISTING_IDS.ward,
        returnFocusTo: screen.getByRole("button", { name: copy.toolbar.create }),
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: editor.createTitle })).not.toBeInTheDocument(),
    );
  });

  it("E2.2 lists another type between the same pair and still creates the new one", async () => {
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({
              category: "social",
              directionality: "symmetric",
              id: EXISTING_IDS.friendship,
              type: "friend_of",
            }),
          }),
        ]),
      ),
    );
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();

    expect(await within(existingBlock()).findByText(copy.types.friend_of)).toBeInTheDocument();
    expect(within(existingBlock()).queryByText(editor.existing.match)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.existing.actions.openDetails }),
    ).not.toBeInTheDocument();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: editor.createTitle })).not.toBeInTheDocument(),
    );
    expect(createBodies()).toEqual([expect.objectContaining({ type: "guardian_of" })]);
  });

  it("E1.3 E2.2 matches a one-way type only in its own direction", async () => {
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({
              category: "social",
              id: EXISTING_IDS.reversedDistrust,
              source: makeRelationshipParticipant({ id: CIRI.id, name: CIRI.name }),
              target: makeRelationshipParticipant({ id: GERALT.id, name: GERALT.name }),
              type: "distrusts",
            }),
          }),
        ]),
      ),
    );
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.distrust);
    const direction = screen.getByRole("radiogroup", { name: editor.orientation.legend });
    expect(
      within(direction).getByRole("radio", { name: ROLE_TEXT.geraltDistrustsCiri }),
    ).toBeChecked();
    expect(await within(existingBlock()).findByText(copy.types.distrusts)).toBeInTheDocument();
    expect(within(existingBlock()).queryByText(editor.existing.match)).not.toBeInTheDocument();
    await userEvent.click(
      within(direction).getByRole("radio", { name: ROLE_TEXT.ciriDistrustsGeralt }),
    );

    expect(within(existingBlock()).getByText(editor.existing.match)).toBeInTheDocument();
  });

  it("E2.2 switches to editing the match for this book when it has no details for it yet", async () => {
    respondToEditable(
      makeEditableRelationship({
        bookStates: [makeEditableBookState({ relationshipId: EXISTING_IDS.conflict })],
        id: EXISTING_IDS.conflict,
      }),
    );
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
          }),
        ]),
      ),
    );
    await renderCreateFromAuthoring(CREATE_CONTEXTS.globalCharacter);

    await chooseBook(SECOND_BOOK.title);
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.guardianship);
    await userEvent.click(
      await within(existingBlock()).findByRole("button", {
        name: editor.existing.actions.addBookDetails,
      }),
    );

    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    expect(await screen.findByText(editor.book.noState)).toBeInTheDocument();
    expect(combobox(editor.book.label)).toHaveTextContent(SECOND_BOOK.title);
  });

  it("E2.4 R25 offers to open the one relationship the server reports as a duplicate", async () => {
    queuePairReplies(
      jsonResponse(makeRelationshipPage([])),
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
          }),
        ]),
      ),
    );
    queueCreateReplies(jsonResponse(SERVER_REPLIES.duplicate, 409));
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    expect(await within(existingBlock()).findByText(editor.existing.empty)).toBeInTheDocument();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: editor.existing.actions.openDetails }),
      ).toHaveLength(2),
    );
    expect(
      within(existingBlock()).getAllByRole("button", {
        name: editor.existing.actions.openDetails,
      }),
    ).toHaveLength(1);
    expect(combobox(editor.type.label)).toHaveAccessibleDescription(editor.errors.duplicateCreate);
  });

  it("E2.4 R25 keeps the general duplicate message when two relationships match", async () => {
    queuePairReplies(
      jsonResponse(makeRelationshipPage([])),
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
          }),
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({
              id: EXISTING_IDS.ward,
              source: makeRelationshipParticipant({ id: CIRI.id, name: CIRI.name }),
              target: makeRelationshipParticipant({ id: GERALT.id, name: GERALT.name }),
              type: "ward_of",
            }),
          }),
        ]),
      ),
    );
    queueCreateReplies(jsonResponse(SERVER_REPLIES.duplicate, 409));
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    expect(await within(existingBlock()).findByText(editor.existing.empty)).toBeInTheDocument();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(
        within(existingBlock()).getAllByRole("button", {
          name: editor.existing.actions.openDetails,
        }),
      ).toHaveLength(2),
    );
    expect(
      screen.getAllByRole("button", { name: editor.existing.actions.openDetails }),
    ).toHaveLength(2);
    expect(combobox(editor.type.label)).toHaveAccessibleDescription(editor.errors.duplicateCreate);
  });

  it.each(PAIR_IN_BOOK_CONTEXTS)(
    "A1 E2.2 leaves the context book out of the pair request in $case",
    async ({ choosePair, context }) => {
      renderCreate(context);

      await choosePair();

      const existing = await screen.findByRole("region", { name: editor.existing.title });
      expect(await within(existing).findByText(editor.existing.empty)).toBeInTheDocument();
      expect(pairRequests().map((url) => Object.fromEntries(url.searchParams))).toEqual([
        PAIR_REQUEST,
      ]);
    },
  );

  it("A1 E2.2 offers details for this book when the match has a state only for another book", async () => {
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            bookSummaries: [
              makeRelationshipBookState({ bookId: SECOND_BOOK.id, bookTitle: SECOND_BOOK.title }),
            ],
            effectiveState: null,
            relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
          }),
        ]),
      ),
    );
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();

    expect(
      await within(existingBlock()).findByRole("button", {
        name: editor.existing.actions.addBookDetails,
      }),
    ).toBeInTheDocument();
    expect(openExistingButton()).toBeInTheDocument();
  });

  it("A1 E2.2 offers only to open a match that already has a state for this book", async () => {
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            bookSummaries: [makeRelationshipBookState({ bookId: BOOK.id, bookTitle: BOOK.title })],
            effectiveState: null,
            relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
          }),
        ]),
      ),
    );
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();

    expect(
      await within(existingBlock()).findByRole("button", {
        name: editor.existing.actions.openDetails,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.existing.actions.addBookDetails }),
    ).not.toBeInTheDocument();
  });

  it("E2.2 asks before leaving typed book details for the existing relationship", async () => {
    const { onOpenDetails } = await chooseMatchedGuardianship();

    await enterDetails();
    await userEvent.click(openExistingButton());

    expect(await discardPrompt()).toBeInTheDocument();
    expect(onOpenDetails).not.toHaveBeenCalled();
  });

  it("E2.2 keeps the typed book details when the author keeps editing", async () => {
    const { onOpenDetails } = await chooseMatchedGuardianship();

    await enterDetails();
    await userEvent.click(openExistingButton());
    await userEvent.click(
      within(await discardPrompt()).getByRole("button", { name: discardChanges.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
    expect(onOpenDetails).not.toHaveBeenCalled();
  });

  it("E2.2 opens the existing relationship once leaving the typed book details is confirmed", async () => {
    const { onOpenDetails } = await chooseMatchedGuardianship();

    await enterDetails();
    await userEvent.click(openExistingButton());
    await userEvent.click(
      within(await discardPrompt()).getByRole("button", { name: discardChanges.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await userEvent.click(openExistingButton());
    await userEvent.click(
      within(await discardPrompt()).getByRole("button", { name: discardChanges.confirm }),
    );

    await waitFor(() =>
      expect(onOpenDetails).toHaveBeenCalledWith({
        bookId: BOOK.id,
        relationshipId: EXISTING_IDS.conflict,
        returnFocusTo: screen.getByRole("button", { name: copy.toolbar.create }),
      }),
    );
    expect(onOpenDetails).toHaveBeenCalledOnce();
  });

  it("E2.2 opens the existing relationship without asking when only the pair, type and roles are chosen", async () => {
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            relationship: makeRelationshipEdge({
              id: EXISTING_IDS.reversedGuardianship,
              source: makeRelationshipParticipant({ id: CIRI.id, name: CIRI.name }),
              target: makeRelationshipParticipant({ id: GERALT.id, name: GERALT.name }),
            }),
          }),
        ]),
      ),
    );
    const { onOpenDetails } = await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(screen.getByRole("radio", { name: ROLE_TEXT.ciriGuardsGeralt }));
    await userEvent.click(
      await within(existingBlock()).findByRole("button", {
        name: editor.existing.actions.openDetails,
      }),
    );

    await waitFor(() =>
      expect(onOpenDetails).toHaveBeenCalledWith({
        bookId: BOOK.id,
        relationshipId: EXISTING_IDS.reversedGuardianship,
        returnFocusTo: screen.getByRole("button", { name: copy.toolbar.create }),
      }),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("E2.2 reports a failed pair load in a status and offers Retry outside it", async () => {
    queuePairReplies(jsonResponse(SERVER_REPLIES.serverError, 500));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();

    await waitFor(() => expect(existingStatus()).toHaveTextContent(editor.existing.error));
    expect(existingRetryButton()).toBeInTheDocument();
    expect(
      within(existingStatus()).queryByRole("button", { name: messages.common.retry }),
    ).not.toBeInTheDocument();
  });

  it("E2.2 keeps a busy Retry focused and ignores presses while the pair loads again", async () => {
    queuePairReplies(
      jsonResponse(SERVER_REPLIES.serverError, 500),
      new Promise<Response>(() => undefined),
    );
    renderCreate(CREATE_CONTEXTS.book);
    await chooseBothParticipants();
    await waitFor(() => expect(existingStatus()).toHaveTextContent(editor.existing.error));
    existingRetryButton().focus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(existingStatus()).toHaveTextContent(editor.existing.loading));
    await userEvent.keyboard("{Enter}");

    const retry = existingRetryButton();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAttribute("aria-busy", "true");
    expect(retry).not.toBeDisabled();
    expect(retry).toHaveFocus();
    expect(pairRequests()).toHaveLength(2);
  });

  it("E2.2 keeps focus on Retry and shows the error again when the retry fails", async () => {
    let answerRetry: (response: Response) => void = () => undefined;
    queuePairReplies(
      jsonResponse(SERVER_REPLIES.serverError, 500),
      new Promise<Response>((resolve) => {
        answerRetry = resolve;
      }),
    );
    renderCreate(CREATE_CONTEXTS.book);
    await chooseBothParticipants();
    await waitFor(() => expect(existingStatus()).toHaveTextContent(editor.existing.error));
    const retry = existingRetryButton();
    retry.focus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(existingStatus()).toHaveTextContent(editor.existing.loading));
    answerRetry(jsonResponse(SERVER_REPLIES.serverError, 500));

    await waitFor(() => expect(existingStatus()).toHaveTextContent(editor.existing.error));
    expect(retry).toHaveFocus();
    expect(retry).not.toHaveAttribute("aria-disabled", "true");
  });

  it("E2.2 asks for the pair again on Retry and moves focus to the block heading on success", async () => {
    queuePairReplies(jsonResponse(SERVER_REPLIES.serverError, 500));
    renderCreate(CREATE_CONTEXTS.book);
    await chooseBothParticipants();
    await waitFor(() => expect(existingStatus()).toHaveTextContent(editor.existing.error));

    await userEvent.click(existingRetryButton());

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: editor.existing.title })).toHaveFocus(),
    );
    expect(within(existingBlock()).getByText(editor.existing.empty)).toBeInTheDocument();
    expect(
      within(existingBlock()).queryByRole("button", { name: messages.common.retry }),
    ).not.toBeInTheDocument();
    expect(pairRequests().map((url) => Object.fromEntries(url.searchParams))).toEqual([
      PAIR_REQUEST,
      PAIR_REQUEST,
    ]);
  });
});

describe("RelationshipEditorDialog create: success", () => {
  it("E3.4 announces the created relationship with an action that opens it", async () => {
    queueCreateReplies(jsonResponse(makeEditableRelationship({ id: EXISTING_IDS.created }), 201));
    const { onOpenDetails } = await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

    expect(toast.success).toHaveBeenCalledWith(copy.toast.created, {
      action: { label: copy.toast.open, onClick: expect.any(Function) },
    });
    const action = lastToastAction();
    renderWithProviders(
      <button onClick={action.onClick} type="button">
        {action.label}
      </button>,
    );
    await userEvent.click(screen.getByRole("button", { name: copy.toast.open }));
    expect(onOpenDetails).toHaveBeenCalledWith({
      bookId: BOOK.id,
      relationshipId: EXISTING_IDS.created,
      returnFocusTo: screen.getByRole("button", { name: copy.toolbar.create }),
    });
  });

  it("E3.4 announces the created relationship without an action when nothing can open it", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await submitAndWaitForClose(onClose);

    expect(toast.success).toHaveBeenCalledWith(copy.toast.created, undefined);
  });
});
