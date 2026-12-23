import "@testing-library/jest-dom/vitest";

import type {
  CharacterRelationshipCustomTypeView,
  CharacterRelationshipListItemView,
  RelationshipRuleFinding,
  RelationshipRuleSeverity,
} from "@app/shared";
import type { ReactNode } from "react";
import type { Action, ExternalToast } from "sonner";

import { createTranslator } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { stubTextMetrics } from "@/features/quotes/model/quotes.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { RelationshipAuthoringContext } from "../model/relationship-authoring";
import type { RelationshipParticipant } from "../model/relationship-form-schema";

import {
  makeCharacterPage,
  makeEditableBookState,
  makeEditableRelationship,
  makeMaskedRelationshipEdge,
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
  CREATE_QUESTIONS,
  CREATE_TYPES,
  createBodies,
  createButton,
  descriptionField,
  endingWith,
  getRequests,
  installCreateApi,
  jsonResponse,
  openSection,
  pairRequests,
  pairSummary,
  pickParticipant,
  pickRole,
  pickType,
  positionsTrigger,
  queryRolePreview,
  queueCheckReplies,
  queueCreateReplies,
  queuePairReplies,
  queueRosterReplies,
  renderCreate,
  renderCreateFromAuthoring,
  respondToCustomTypes,
  respondToEditable,
  roleGroup,
  roleOption,
  rolePreview,
  roleSummary,
  rosterPaths,
  spoilersTrigger,
  stateTrigger,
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
const ruleCopy = editor.rules;
const discardChanges = messages.common.discardChanges;

const translate = createTranslator({ locale: "uk", messages, namespace: "relationships" });

const { first: BOOK, second: SECOND_BOOK } = CREATE_BOOKS;
const { ciri: CIRI, geralt: GERALT, yennefer: YENNEFER } = CREATE_PEOPLE;

const TARGARYENS = {
  aegon: {
    avatarUrl: null,
    id: "a0a0a0a0-0000-4000-8000-000000000005",
    name: "Aegon I Targaryen",
  },
  rhaenyra: {
    avatarUrl: null,
    id: "b0b0b0b0-0000-4000-8000-000000000006",
    name: "Rhaenyra Targaryen",
  },
} as const satisfies Record<string, RelationshipParticipant>;

const RHAENYRA_PROFILE = {
  ...CREATE_CONTEXTS.characterInBook,
  focusCharacter: TARGARYENS.rhaenyra,
  scope: { ...CREATE_CONTEXTS.characterInBook.scope, characterId: TARGARYENS.rhaenyra.id },
} as const satisfies RelationshipAuthoringContext;

const ROLE_TEXT = {
  aegonIsAncestor: roleSummary({
    source: TARGARYENS.aegon,
    target: TARGARYENS.rhaenyra,
    type: "ancestor_of",
  }),
  ciriGuardsGeralt: roleSummary({ source: CIRI, target: GERALT, type: "guardian_of" }),
  geraltGuardsCiri: roleSummary({ source: GERALT, target: CIRI, type: "guardian_of" }),
  siblings: pairSummary({ first: GERALT, second: CIRI, title: "брати чи сестри" }),
  yenneferMentorsGeralt: roleSummary({
    gender: "female",
    source: YENNEFER,
    target: GERALT,
    type: "mentor_of",
  }),
} as const;

const KIN_ROLES = {
  daughter: translate("kinRoles.child", { gender: "female" }).toLocaleLowerCase("uk"),
  father: translate("kinRoles.parent", { gender: "male" }).toLocaleLowerCase("uk"),
  mother: translate("kinRoles.parent", { gender: "female" }).toLocaleLowerCase("uk"),
  son: translate("kinRoles.child", { gender: "male" }).toLocaleLowerCase("uk"),
} as const;

const PARENTHOOD = {
  geraltAsFather: sideRoleText({ name: GERALT.name, role: KIN_ROLES.father }),
  geraltAsSon: sideRoleText({ name: GERALT.name, role: KIN_ROLES.son }),
  geraltFatherOfYennefer: translate.markup("editor.role.kinSummary", {
    role: KIN_ROLES.father,
    source: GERALT.name,
    strong: (chunks: string) => chunks,
    target: YENNEFER.name,
  }),
  roster: makeCharacterPage([
    { ...makeRosterCharacter(YENNEFER), gender: "female" },
    { ...makeRosterCharacter(GERALT), gender: "male" },
  ]),
  yenneferAsDaughter: sideRoleText({ name: YENNEFER.name, role: KIN_ROLES.daughter }),
  yenneferAsMother: sideRoleText({ name: YENNEFER.name, role: KIN_ROLES.mother }),
  yenneferMotherOfGeralt: translate.markup("editor.role.kinSummary", {
    role: KIN_ROLES.mother,
    source: YENNEFER.name,
    strong: (chunks: string) => chunks,
    target: GERALT.name,
  }),
} as const;

const EXISTING_TITLES = {
  friendship: translate("pairTitles.friend_of", { first: "other", second: "other" }),
} as const;

const EXISTING_IDS = {
  conflict: "rel-conflict",
  created: "rel-created",
  friendship: "rel-friendship",
  hiddenParenthood: "rel-hidden-parenthood",
  masked: "rel-masked",
  parenthood: "rel-parenthood",
  reversedDistrust: "rel-reversed-distrust",
  reversedGuardianship: "rel-reversed-guardianship",
  siblings: "rel-siblings",
  stepParenthood: "rel-step-parenthood",
  ward: "rel-ward",
} as const;

const RULE_PEOPLE = {
  ciri: makeRelationshipParticipant({ gender: "female", id: CIRI.id, name: CIRI.name }),
  geralt: makeRelationshipParticipant({ gender: "male", id: GERALT.id, name: GERALT.name }),
} as const;

const RULE_PAIR_ITEMS = {
  hiddenParenthood: makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      id: EXISTING_IDS.hiddenParenthood,
      source: RULE_PEOPLE.geralt,
      target: RULE_PEOPLE.ciri,
      type: "biological_parent_of",
      typeHidden: true,
    }),
  }),
  maskedRelationship: makeRelationshipListItem({
    relationship: makeMaskedRelationshipEdge({
      id: EXISTING_IDS.masked,
      source: RULE_PEOPLE.geralt,
      target: RULE_PEOPLE.ciri,
    }),
  }),
  parenthood: makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      id: EXISTING_IDS.parenthood,
      source: RULE_PEOPLE.geralt,
      target: RULE_PEOPLE.ciri,
      type: "biological_parent_of",
    }),
  }),
  siblings: makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      directionality: "symmetric",
      id: EXISTING_IDS.siblings,
      source: RULE_PEOPLE.geralt,
      target: RULE_PEOPLE.ciri,
      type: "sibling_of",
    }),
  }),
  stepParenthood: makeRelationshipListItem({
    relationship: makeRelationshipEdge({
      id: EXISTING_IDS.stepParenthood,
      source: RULE_PEOPLE.geralt,
      target: RULE_PEOPLE.ciri,
      type: "step_parent_of",
    }),
  }),
} as const;

const PAIR_RULES = {
  codes: { conflict: "relationship_rule_conflict", warning: "relationship_rule_warning" },
  halfSiblings: {
    option: editor.type.catalogLabels.half_sibling_of,
    search: copy.types.half_sibling_of,
  },
  titles: {
    geraltFatherOfCiri: translate("pairTitles.biological_parent_of", {
      first: "male",
      second: "female",
    }),
  },
} as const;

const RULE_REASONS = {
  ancestryCycle: translate("editor.rules.finding.lineageCycle", {
    candidate: CREATE_TYPES.ancestry.option,
  }),
  ancestryRedundant: translate("editor.rules.finding.info", {
    existing: PAIR_RULES.titles.geraltFatherOfCiri,
  }),
  hiddenBlock: translate("editor.rules.finding.hidden", { severity: "block" }),
  hiddenWarning: translate("editor.rules.finding.hidden", { severity: "warning" }),
  siblingsUnderFather: translate("editor.rules.finding.block", {
    candidate: CREATE_TYPES.siblings.option,
    existing: PAIR_RULES.titles.geraltFatherOfCiri,
  }),
} as const;

const RULE_FINDINGS = {
  hiddenRelationship: [{ relationshipId: EXISTING_IDS.masked, rule: null, severity: "block" }],
  hiddenWarnings: [
    { relationshipId: EXISTING_IDS.masked, rule: null, severity: "warning" },
    { relationshipId: EXISTING_IDS.hiddenParenthood, rule: null, severity: "warning" },
  ],
  lineageCycle: [{ relationshipId: null, rule: "lineage_cycle", severity: "warning" }],
  pairWarningAndCycle: [
    { relationshipId: EXISTING_IDS.parenthood, rule: "mutual_parenthood", severity: "warning" },
    { relationshipId: null, rule: "lineage_cycle", severity: "warning" },
  ],
  siblingsUnderParent: [
    {
      relationshipId: EXISTING_IDS.parenthood,
      rule: "biological_parent_full_sibling",
      severity: "block",
    },
  ],
} as const satisfies Record<string, readonly RelationshipRuleFinding[]>;

const QUALIFIED_CIRI = { id: CIRI.id, name: "Цірі (Ластівка)", qualifier: "Ластівка" } as const;

const BOOK_TITLE_BOX = {
  clamped: { clientHeight: 20, clientWidth: 120, scrollHeight: 20, scrollWidth: 400 },
  fitting: { clientHeight: 20, clientWidth: 200, scrollHeight: 20, scrollWidth: 200 },
} as const;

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
  tooManyRequests: { message: "Too many requests" },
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

const RENAMED_OWN_TYPE = {
  first: "наставник",
  other: "учень",
  sameRetyped: { shown: "Наставник", typed: "Наставник " },
} as const;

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

async function chooseAncestry(ancestor: RelationshipParticipant) {
  await chooseBothParticipants();
  await pickType(CREATE_TYPES.ancestry);
  await pickRole({ name: ancestor.name, question: CREATE_QUESTIONS.ancestry });
}

async function chooseBook(title: string) {
  await userEvent.click(combobox(editor.book.label));
  await userEvent.click(await screen.findByRole("option", { name: title }));
}

async function chooseBothParticipants() {
  await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
  await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
}

async function chooseHalfSiblingsBesideParenthood() {
  queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
  const { onClose } = renderCreate(CREATE_CONTEXTS.book);
  await chooseBothParticipants();
  await pickType(PAIR_RULES.halfSiblings);
  await findRuleNotice("warning");
  return { onClose };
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
  await within(await findDuplicateNotice()).findByRole("button", {
    name: editor.existing.actions.openDetails,
  });
  return { onOpenDetails };
}

async function chooseOwnDirectedRole() {
  await chooseBothParticipants();
  await startOwnType();
  await userEvent.type(ownTypeName(), RENAMED_OWN_TYPE.first);
  await userEvent.click(customDirection(editor.customType.directed));
  await pickRole({ name: GERALT.name, question: ownTypeQuestion(RENAMED_OWN_TYPE.first) });
}

async function chooseSiblings() {
  await chooseBothParticipants();
  await pickType(CREATE_TYPES.siblings);
}

async function chooseSiblingsOverParenthood() {
  queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
  renderCreate(CREATE_CONTEXTS.book);
  await chooseSiblings();
  await findRuleNotice("block");
}

function confirmationBox(): HTMLElement {
  return screen.getByRole("checkbox", { name: ruleCopy.confirm });
}

function customDirection(name: string): HTMLElement {
  return within(screen.getByRole("radiogroup", { name: editor.type.directionality })).getByRole(
    "radio",
    { name },
  );
}

function discardPrompt(): Promise<HTMLElement> {
  return screen.findByRole("alertdialog", { name: messages.common.discardChanges.title });
}

function duplicateNotice(): HTMLElement {
  return screen.getByRole("group", { name: editor.existing.duplicateTitle });
}

async function enterDetails() {
  await openSection("state");
  await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
}

function existingBlock(): HTMLElement {
  return screen.getByRole("region", { name: existingBlockName });
}

function existingBlockName(name: string): boolean {
  if (name === editor.existing.title) return true;
  const count = Number.parseInt(name.replaceAll(/\D/g, ""), 10);
  return Number.isInteger(count) && name === existingSummary(count);
}

function existingRetryButton(): HTMLElement {
  return within(existingBlock()).getByRole("button", { name: messages.common.retry });
}

function existingSummary(count: number): string {
  return translate("editor.existing.summary", { count });
}

async function expandExisting() {
  await userEvent.click(await screen.findByRole("button", { name: editor.existing.showAll }));
}

async function findConfirmation(): Promise<HTMLElement> {
  return within(await findRuleNotice("warning")).findByRole("checkbox", {
    name: ruleCopy.confirm,
  });
}

function findDuplicateNotice(): Promise<HTMLElement> {
  return screen.findByRole("group", { name: editor.existing.duplicateTitle });
}

function findRuleNotice(severity: RelationshipRuleSeverity): Promise<HTMLElement> {
  return screen.findByRole("region", { name: ruleCopy[severity].title });
}

function friendshipPairReply(): Response {
  return jsonResponse(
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
  );
}

function introducedPosition(role: "spinbutton" | "textbox", name: string): HTMLElement {
  return within(screen.getByRole("group", { name: editor.positions.introducedHeading })).getByRole(
    role,
    { name },
  );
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
  return within(duplicateNotice()).getByRole("button", {
    name: editor.existing.actions.openDetails,
  });
}

function ownTypeName(): HTMLElement {
  return combobox(editor.type.customLabel);
}

function ownTypeQuestion(name: string): string {
  return editor.role.customQuestion.replace("{type}", name);
}

function pairReplyOf(...items: CharacterRelationshipListItemView[]): Response {
  return jsonResponse(makeRelationshipPage(items));
}

function pairStatusRegion(): HTMLElement {
  const [, pairStatus] = screen.getAllByRole("status");
  if (pairStatus === undefined) throw new Error("the dialog shows no status");
  return pairStatus;
}

function pickerOptionLabels(category: StandardCategory): string[] {
  const options: readonly PickerOption[] = PICKER_OPTIONS[category];
  const catalogLabels: Partial<Record<CatalogTypeKey, string>> = editor.type.catalogLabels;
  return options.map((option) => {
    const catalogLabel = catalogLabels[typeof option === "string" ? option : option[0]];
    if (catalogLabel !== undefined) return catalogLabel;
    if (typeof option === "string") return copy.types[option];
    const [roleA, roleB] = option;
    return typePairLabel(copy.types[roleA], copy.types[roleB]);
  });
}

async function reachOwnedDuplicate(): Promise<HTMLElement> {
  queueCreateReplies(jsonResponse(SERVER_REPLIES.duplicate, 409));
  await renderCreateFromAuthoring(CREATE_CONTEXTS.book);
  await chooseGuardianship();
  await userEvent.click(createButton());
  return screen.findByRole("button", { name: editor.existing.actions.editOwned });
}

function recordResizeObservers(): (target: Element) => void {
  const observers: RecordingResizeObserver[] = [];

  class RecordingResizeObserver implements ResizeObserver {
    private readonly callback: ResizeObserverCallback;
    private readonly targets = new Set<Element>();

    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      observers.push(this);
    }

    disconnect() {
      this.targets.clear();
    }

    observe(target: Element) {
      this.targets.add(target);
    }

    resizeIfWatching(target: Element) {
      if (this.targets.has(target)) this.callback([], this);
    }

    unobserve(target: Element) {
      this.targets.delete(target);
    }
  }

  vi.stubGlobal("ResizeObserver", RecordingResizeObserver);

  return (target) => {
    for (const observer of observers) observer.resizeIfWatching(target);
  };
}

async function renameOwnType(name: string) {
  await userEvent.clear(ownTypeName());
  await userEvent.type(ownTypeName(), name);
  await userEvent.click(customDirection(editor.customType.directed));
}

function ruleNotice(severity: RelationshipRuleSeverity): HTMLElement {
  return screen.getByRole("region", { name: ruleCopy[severity].title });
}

function ruleReply(
  kind: keyof typeof PAIR_RULES.codes,
  findings: readonly RelationshipRuleFinding[],
): Response {
  return jsonResponse(
    {
      code: PAIR_RULES.codes[kind],
      details: { findings },
      message: "The relationship breaks a pair rule",
    },
    409,
  );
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

function serveOwnedLookup(
  items: ReturnType<typeof makeEditableRelationship>[],
  status = 200,
): URL[] {
  const lookups: URL[] = [];
  const fixtureFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname !== `${CREATE_API.relationships}/owned`) return fixtureFetch(input, init);
    lookups.push(url);
    return Promise.resolve(
      jsonResponse(
        {
          items,
          page: 1,
          pagesCount: items.length === 0 ? 0 : 1,
          pageSize: 100,
          totalCount: items.length,
        },
        status,
      ),
    );
  });
  return lookups;
}

function shownTypeCategories(): StandardCategory[] {
  const list = within(typeList());
  return STANDARD_CATALOG.categories.filter(
    (category) => list.queryByRole("group", { name: copy.categories[category] }) !== null,
  );
}

function sideRoleText({ name, role }: { name: string; role: string }): string {
  return translate.markup("sideRole", { name, role, strong: (chunks: string) => chunks });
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

async function submitWithoutRole() {
  await chooseBothParticipants();
  await pickType(CREATE_TYPES.guardianship);
  await userEvent.click(createButton());
  expect(await screen.findByText(editor.role.required)).toBeInTheDocument();
}

async function tickConfirmation() {
  await userEvent.click(await findConfirmation());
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
        category: "family",
        confirmWarnings: false,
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

  it("R02 R45 keeps the page character fixed and offers whom to relate it with only from the book", async () => {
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
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });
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
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });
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

  it("T7 D4 shows the fixed book as one labelled row with no full title control while it fits", () => {
    onTestFinished(stubTextMetrics(BOOK_TITLE_BOX.fitting));
    renderCreate(CREATE_CONTEXTS.book);

    expect(screen.getByText(editor.book.current)).toBeInTheDocument();
    expect(screen.getByText(BOOK.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.book.showFullTitle }),
    ).not.toBeInTheDocument();
  });

  it("T7 D4 reveals the whole book title on hover once the row cuts it short", async () => {
    onTestFinished(stubTextMetrics(BOOK_TITLE_BOX.clamped));
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.hover(await screen.findByRole("button", { name: editor.book.showFullTitle }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(BOOK.title);
  });

  it("T7 D4 reveals the whole book title on keyboard focus once the row cuts it short", async () => {
    onTestFinished(stubTextMetrics(BOOK_TITLE_BOX.clamped));
    renderCreate(CREATE_CONTEXTS.book);

    const fullTitle = await screen.findByRole("button", { name: editor.book.showFullTitle });
    await act(async () => {
      fullTitle.focus();
    });

    expect(await screen.findByRole("tooltip")).toHaveTextContent(BOOK.title);
  });

  it("T7 D4 opens the whole book title on a click and closes it on the next click", async () => {
    onTestFinished(stubTextMetrics(BOOK_TITLE_BOX.clamped));
    renderCreate(CREATE_CONTEXTS.book);

    const fullTitle = await screen.findByRole("button", { name: editor.book.showFullTitle });
    await userEvent.click(fullTitle);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(BOOK.title);
    await userEvent.click(fullTitle);

    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it.each([
    { key: "{Enter}", name: "Enter" },
    { key: " ", name: "Space" },
  ])("T7 D4 hides and shows the whole book title again with $name", async ({ key }) => {
    onTestFinished(stubTextMetrics(BOOK_TITLE_BOX.clamped));
    renderCreate(CREATE_CONTEXTS.book);

    const fullTitle = await screen.findByRole("button", { name: editor.book.showFullTitle });
    await act(async () => {
      fullTitle.focus();
    });
    expect(await screen.findByRole("tooltip")).toHaveTextContent(BOOK.title);
    await userEvent.keyboard(key);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    await userEvent.keyboard(key);

    expect(await screen.findByRole("tooltip")).toHaveTextContent(BOOK.title);
  });

  it("T7 D4 closes the whole book title with Escape and keeps the dialog open", async () => {
    onTestFinished(stubTextMetrics(BOOK_TITLE_BOX.clamped));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    const fullTitle = await screen.findByRole("button", { name: editor.book.showFullTitle });
    await act(async () => {
      fullTitle.focus();
    });
    expect(await screen.findByRole("tooltip")).toHaveTextContent(BOOK.title);
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("T7 D4 keeps the whole book title closed when the row cuts it short again after it fit", async () => {
    onTestFinished(stubTextMetrics(BOOK_TITLE_BOX.clamped));
    const reportResize = recordResizeObservers();
    renderCreate(CREATE_CONTEXTS.book);
    const bookTitle = screen.getByText(BOOK.title);

    await userEvent.click(await screen.findByRole("button", { name: editor.book.showFullTitle }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(BOOK.title);
    const clampTitleAgain = stubTextMetrics(BOOK_TITLE_BOX.fitting);
    await act(async () => {
      reportResize(bookTitle);
    });
    expect(
      screen.queryByRole("button", { name: editor.book.showFullTitle }),
    ).not.toBeInTheDocument();
    clampTitleAgain();
    await act(async () => {
      reportResize(bookTitle);
    });

    expect(
      await screen.findByRole("button", { name: editor.book.showFullTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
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

    expect(roleGroup(CREATE_QUESTIONS.guardianship)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.participants.swap }),
    ).not.toBeInTheDocument();
  });

  it("R11 swaps two free characters on screen, keeps the role on the same person and the saved endpoints", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(screen.getByRole("button", { name: editor.participants.swap }));

    expect(combobox(editor.participants.source)).toHaveTextContent(CIRI.name);
    expect(combobox(editor.participants.target)).toHaveTextContent(GERALT.name);
    expect(
      roleOption({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship }),
    ).toBeChecked();
    expect(
      roleOption({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship }),
    ).not.toBeChecked();
    expect(rolePreview(ROLE_TEXT.geraltGuardsCiri)).toBeInTheDocument();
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

  it("T7 shows the page character as a read-only row with its avatar beside the second character", async () => {
    renderCreate({
      ...CREATE_CONTEXTS.characterInBook,
      focusCharacter: { ...GERALT, avatarUrl: RELATIONSHIP_FIXTURE.avatarUrl },
    });

    const participants = screen.getByRole("group", { name: editor.participants.legend });
    expect(within(participants).getByText(GERALT.name)).toBeInTheDocument();
    expect(within(participants).getByText(editor.participants.focus)).toBeInTheDocument();
    expect(await within(participants).findByRole("presentation")).toHaveAttribute(
      "src",
      RELATIONSHIP_FIXTURE.avatarUrl,
    );
    expect(
      within(participants).getByRole("combobox", { name: editor.participants.target }),
    ).toHaveTextContent(editor.picker.placeholder);
    expect(
      within(participants).queryByRole("combobox", { name: editor.participants.source }),
    ).not.toBeInTheDocument();
    expect(within(participants).getAllByRole("combobox")).toHaveLength(1);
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
    expect(screen.queryByRole("radio", { name: GERALT.name })).not.toBeInTheDocument();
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
    const ownQuestion = ownTypeQuestion(SAVED_CUSTOM_TYPES.directed.name);
    expect(roleOption({ name: GERALT.name, question: ownQuestion })).not.toBeChecked();
    expect(roleOption({ name: CIRI.name, question: ownQuestion })).not.toBeChecked();
    await userEvent.click(customDirection(editor.customType.symmetric));
    expect(screen.queryByRole("radiogroup", { name: ownQuestion })).not.toBeInTheDocument();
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
    const ownQuestion = ownTypeQuestion(SAVED_CUSTOM_TYPES.symmetric.name);
    expect(roleOption({ name: GERALT.name, question: ownQuestion })).not.toBeChecked();
    expect(roleOption({ name: CIRI.name, question: ownQuestion })).not.toBeChecked();
    await pickRole({ name: GERALT.name, question: ownQuestion });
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

describe("RelationshipEditorDialog create: role question", () => {
  it("P08 asks no role question until both characters and a type are chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
    await pickType(CREATE_TYPES.guardianship);

    expect(
      screen.queryByRole("radiogroup", { name: CREATE_QUESTIONS.guardianship }),
    ).not.toBeInTheDocument();
  });

  it("R07 E1.3 asks who holds the role with both names in a stable order and none chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.guardianship);

    const [first, second] = within(roleGroup(CREATE_QUESTIONS.guardianship)).getAllByRole("radio");
    expect(first).toHaveAccessibleName(GERALT.name);
    expect(second).toHaveAccessibleName(CIRI.name);
    expect(first).not.toBeChecked();
    expect(second).not.toBeChecked();
    expect(queryRolePreview(ROLE_TEXT.geraltGuardsCiri)).not.toBeInTheDocument();
    expect(queryRolePreview(ROLE_TEXT.ciriGuardsGeralt)).not.toBeInTheDocument();
  });

  it("D3 keeps Create inactive yet focusable and described by the incomplete hint while the role is missing", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.guardianship);

    expect(createButton()).toHaveAttribute("aria-disabled", "true");
    expect(createButton()).toBeEnabled();
    expect(createButton()).toHaveAccessibleDescription(editor.actions.incompleteHint);
  });

  it("D3 makes Create active once a role is chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.guardianship);
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });

    expect(createButton()).not.toHaveAttribute("aria-disabled");
  });

  it.each([
    { how: "a click", submit: () => userEvent.click(createButton()) },
    {
      how: "Enter",
      submit: async () => {
        await act(async () => {
          createButton().focus();
        });
        await userEvent.keyboard("{Enter}");
      },
    },
  ])("D3 sends nothing on $how without a role and focuses the question", async ({ submit }) => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.guardianship);
    await submit();

    await waitFor(() =>
      expect(
        roleOption({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship }),
      ).toHaveFocus(),
    );
    expect(writeRequests()).toEqual([]);
  });

  it("D3 shows the missing role error after Create and describes the question with it", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.guardianship);
    expect(screen.queryByText(editor.role.required)).not.toBeInTheDocument();
    await userEvent.click(createButton());

    const roleError = await screen.findByText(editor.role.required);
    expect(roleError).toHaveRole("alert");
    expect(createButton()).toHaveAttribute("aria-disabled", "true");
    expect(writeRequests()).toEqual([]);
    expect(roleGroup(CREATE_QUESTIONS.guardianship)).toHaveAttribute(
      "aria-describedby",
      roleError.id,
    );
    expect(roleGroup(CREATE_QUESTIONS.guardianship)).toHaveAttribute("aria-invalid", "true");
  });

  it("D3 drops the missing role error once a role is chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);
    await submitWithoutRole();

    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });

    expect(screen.queryByText(editor.role.required)).not.toBeInTheDocument();
    expect(roleGroup(CREATE_QUESTIONS.guardianship)).not.toHaveAttribute("aria-invalid");
  });

  it("D3 shows the role and field errors on the first Create, focuses the question and opens the field's section", async () => {
    renderCreate(CREATE_CONTEXTS.book);
    await chooseBothParticipants();
    await pickType(CREATE_TYPES.guardianship);
    await openSection("positions");
    await userEvent.type(introducedPosition("textbox", editor.positions.audio), "abc");
    await userEvent.click(positionsTrigger());
    await waitFor(() => expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false"));

    await userEvent.click(createButton());

    expect(await screen.findByText(editor.role.required)).toBeVisible();
    expect(screen.getByText(editor.errors.audioInvalid)).toBeVisible();
    await waitFor(() =>
      expect(
        roleOption({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship }),
      ).toHaveFocus(),
    );
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(writeRequests()).toEqual([]);
  });

  it.each([
    {
      change: () => pickParticipant({ name: YENNEFER.name, slot: editor.participants.target }),
      question: CREATE_QUESTIONS.guardianship,
      what: "a character",
    },
    {
      change: () => pickType(CREATE_TYPES.mentorship),
      question: CREATE_QUESTIONS.mentorship,
      what: "the type",
    },
  ])(
    "D3 drops the missing role error once $what changes and asks the question again",
    async ({ change, question }) => {
      renderCreate(CREATE_CONTEXTS.book);
      await submitWithoutRole();

      await change();

      expect(screen.queryByText(editor.role.required)).not.toBeInTheDocument();
      expect(roleGroup(question)).not.toHaveAttribute("aria-invalid");
      expect(createButton()).toHaveAttribute("aria-disabled", "true");
    },
  );

  it("R08 sums up the chosen role in one line and sends the reversed endpoints with the same type", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.guardianship);
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship });
    expect(rolePreview(ROLE_TEXT.ciriGuardsGeralt)).toBeInTheDocument();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        directionality: "directed",
        sourceCharacterId: CIRI.id,
        targetCharacterId: GERALT.id,
        type: "guardian_of",
      }),
    ]);
  });

  it("sums up the ancestry from Rhaenyra's page once Aegon I is chosen and saves Aegon I as the source", async () => {
    queueRosterReplies(
      jsonResponse(
        makeCharacterPage([TARGARYENS.aegon, TARGARYENS.rhaenyra].map(makeRosterCharacter)),
      ),
    );
    const { onClose } = renderCreate(RHAENYRA_PROFILE);

    await pickParticipant({ name: TARGARYENS.aegon.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.ancestry);
    await pickRole({ name: TARGARYENS.aegon.name, question: CREATE_QUESTIONS.ancestry });
    expect(rolePreview(ROLE_TEXT.aegonIsAncestor)).toBeInTheDocument();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        category: "family",
        directionality: "directed",
        sourceCharacterId: TARGARYENS.aegon.id,
        targetCharacterId: TARGARYENS.rhaenyra.id,
        type: "ancestor_of",
      }),
    ]);
  });

  it("R06 E1.3 asks no role for siblings, shows no visible summary and creates without a role", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(CREATE_TYPES.siblings);
    expect(screen.queryByRole("radio", { name: GERALT.name })).not.toBeInTheDocument();
    expect(queryRolePreview(ROLE_TEXT.siblings)).not.toBeInTheDocument();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        category: "family",
        directionality: "symmetric",
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
        type: "sibling_of",
      }),
    ]);
  });

  it("R07 names each parent by gender with the other side as its description and saves the chosen father as the source", async () => {
    queueRosterReplies(jsonResponse(PARENTHOOD.roster), jsonResponse(PARENTHOOD.roster));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await pickParticipant({ name: YENNEFER.name, slot: editor.participants.source });
    await pickParticipant({ name: GERALT.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.parenthood);

    const mother = { name: PARENTHOOD.yenneferAsMother, question: CREATE_QUESTIONS.kinship };
    const father = { name: PARENTHOOD.geraltAsFather, question: CREATE_QUESTIONS.kinship };
    expect(roleOption(mother)).toHaveAccessibleDescription(PARENTHOOD.geraltAsSon);
    expect(roleOption(father)).toHaveAccessibleDescription(PARENTHOOD.yenneferAsDaughter);
    await pickRole(father);
    expect(rolePreview(PARENTHOOD.geraltFatherOfYennefer)).toBeInTheDocument();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        category: "family",
        directionality: "directed",
        sourceCharacterId: GERALT.id,
        targetCharacterId: YENNEFER.id,
        type: "biological_parent_of",
      }),
    ]);
  });

  it.each([
    {
      role: { name: PARENTHOOD.yenneferAsMother, question: CREATE_QUESTIONS.kinship },
      summary: PARENTHOOD.yenneferMotherOfGeralt,
      type: CREATE_TYPES.parenthood,
      what: "mother",
    },
    {
      role: { name: YENNEFER.name, question: CREATE_QUESTIONS.mentorship },
      summary: ROLE_TEXT.yenneferMentorsGeralt,
      type: CREATE_TYPES.mentorship,
      what: "mentor",
    },
  ])("R07 sums up a female $what in the feminine form", async ({ role, summary, type }) => {
    queueRosterReplies(jsonResponse(PARENTHOOD.roster), jsonResponse(PARENTHOOD.roster));
    renderCreate(CREATE_CONTEXTS.book);

    await pickParticipant({ name: YENNEFER.name, slot: editor.participants.source });
    await pickParticipant({ name: GERALT.name, slot: editor.participants.target });
    await pickType(type);
    await pickRole(role);

    expect(rolePreview(summary)).toBeInTheDocument();
  });

  it("P11 clears the chosen role when a character changes", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await pickParticipant({ name: YENNEFER.name, slot: editor.participants.target });

    expect(
      roleOption({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship }),
    ).not.toBeChecked();
    expect(
      roleOption({ name: YENNEFER.name, question: CREATE_QUESTIONS.guardianship }),
    ).not.toBeChecked();
    expect(createButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("P11 clears the chosen role when another type is chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await pickType(CREATE_TYPES.mentorship);

    expect(
      screen.queryByRole("radiogroup", { name: CREATE_QUESTIONS.guardianship }),
    ).not.toBeInTheDocument();
    expect(
      roleOption({ name: GERALT.name, question: CREATE_QUESTIONS.mentorship }),
    ).not.toBeChecked();
    expect(
      roleOption({ name: CIRI.name, question: CREATE_QUESTIONS.mentorship }),
    ).not.toBeChecked();
  });

  it("P11 clears the chosen role when the own directed type is renamed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseOwnDirectedRole();
    await renameOwnType(RENAMED_OWN_TYPE.other);

    const question = ownTypeQuestion(RENAMED_OWN_TYPE.other);
    expect(roleOption({ name: GERALT.name, question })).not.toBeChecked();
    expect(roleOption({ name: CIRI.name, question })).not.toBeChecked();
    expect(createButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("P11 keeps the chosen role when the own type is retyped with another case and a trailing space", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseOwnDirectedRole();
    await renameOwnType(RENAMED_OWN_TYPE.sameRetyped.typed);

    const question = ownTypeQuestion(RENAMED_OWN_TYPE.sameRetyped.shown);
    expect(roleOption({ name: GERALT.name, question })).toBeChecked();
    expect(roleOption({ name: CIRI.name, question })).not.toBeChecked();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
  });

  it("P07 R08 lets the page character become the target while it stays fixed", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.characterInBook);

    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.guardianship);
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship });
    expect(screen.getByText(editor.participants.focus)).toBeInTheDocument();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({ sourceCharacterId: CIRI.id, targetCharacterId: GERALT.id }),
    ]);
  });

  it("R41 shows no roles and no canonical toggle while creating", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await openSection("state");
    await openSection("positions");
    await openSection("spoilers");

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

  it("R53 keeps the pair, type and role when both characters are in the new book", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship });
    await chooseBook(BOOK.title);

    await waitFor(() => expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name));
    expect(combobox(editor.participants.source)).toHaveTextContent(GERALT.name);
    expect(combobox(editor.type.label)).toHaveTextContent(CREATE_TYPES.guardianship.option);
    expect(roleOption({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship })).toBeChecked();
  });

  it("R53 hides the old names during the check and offers a retry when it fails", async () => {
    const held: { resolve: (response: Response) => void } = { resolve: () => undefined };
    queueCheckReplies(
      new Promise<Response>((resolve) => {
        held.resolve = resolve;
      }),
    );
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await chooseBook(BOOK.title);

    expect(await screen.findByText(messages.common.selectionCheck.checking)).toBeInTheDocument();
    expect(screen.queryByText(GERALT.name)).not.toBeInTheDocument();
    expect(screen.queryByText(CIRI.name)).not.toBeInTheDocument();
    expect(combobox(editor.participants.source)).toBeDisabled();

    held.resolve(jsonResponse({ message: "boom" }, 422));
    expect(await screen.findByText(messages.common.selectionCheck.failed)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    await waitFor(() =>
      expect(combobox(editor.participants.source)).toHaveTextContent(GERALT.name),
    );
    expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name);
  });

  it("R53 drops the characters missing from the new book, keeps the type and asks for the role again", async () => {
    queueCheckReplies(jsonResponse(makeCharacterPage([])));
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship });
    await enterDetails();
    await chooseBook(BOOK.title);
    await userEvent.click(
      await screen.findByRole("button", { name: editor.book.changeConfirm.confirm }),
    );

    expect(combobox(editor.book.label)).toHaveTextContent(BOOK.title);
    expect(await screen.findByText(messages.common.selectionCheck.dropped.all)).toBeInTheDocument();
    expect(combobox(editor.participants.source)).toHaveTextContent(editor.picker.placeholder);
    expect(combobox(editor.participants.target)).toHaveTextContent(editor.picker.placeholder);
    expect(combobox(editor.type.label)).toHaveTextContent(CREATE_TYPES.guardianship.option);
    await chooseBothParticipants();
    expect(
      roleOption({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship }),
    ).not.toBeChecked();
    expect(
      roleOption({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship }),
    ).not.toBeChecked();
    expect(rosterPaths()).toEqual([
      `/api/books/${SECOND_BOOK.id}/characters`,
      `/api/books/${BOOK.id}/characters`,
    ]);
  });

  it("R16 R53 starts the new book with default details and collapsed sections", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await enterDetails();
    await openSection("positions");
    await openSection("spoilers");
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.hideType }));
    await chooseBook(BOOK.title);
    await userEvent.click(
      await screen.findByRole("button", { name: editor.book.changeConfirm.confirm }),
    );
    await waitFor(() => expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name));

    expect(stateTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(stateTrigger()).toHaveAccessibleDescription(
      `${copy.statuses.active} · ${editor.state.summaryNoDescription}`,
    );
    expect(spoilersTrigger()).toHaveTextContent(editor.spoilers.summaryNone);
    await openSection("state");
    expect(descriptionField()).toHaveValue("");
  });

  it("R16 P1-3 switches the book straight away once the details are back to defaults", async () => {
    renderCreate(CREATE_CONTEXTS.series);

    await chooseGuardianship();
    await openSection("spoilers");
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.hideType }));
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.hideType }));
    await openSection("state");
    await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
    await userEvent.clear(descriptionField());
    await chooseBook(BOOK.title);

    await waitFor(() => expect(combobox(editor.book.label)).toHaveTextContent(BOOK.title));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(combobox(editor.participants.source)).toHaveTextContent(GERALT.name),
    );
  });

  it("R53 keeps the page character when a global character's book changes", async () => {
    queueCheckReplies(jsonResponse(makeCharacterPage([])));
    renderCreate(CREATE_CONTEXTS.globalCharacter);

    await chooseBook(BOOK.title);
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await chooseBook(SECOND_BOOK.title);

    expect(await screen.findByText(messages.common.selectionCheck.dropped.all)).toBeInTheDocument();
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
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship });
    await userEvent.click(createButton());

    const secondCard = await screen.findByRole("combobox", { name: editor.participants.target });
    await waitFor(() => expect(secondCard).toHaveFocus());
    expect(secondCard).toHaveAccessibleDescription(editor.errors.invalidValue);
    expect(combobox(editor.participants.source)).toHaveAttribute("aria-invalid", "false");
  });

  it("R25 R57 M14 W84 keeps the draft and says the record already exists when no listed relationship matches", async () => {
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
    expect(await screen.findByText(editor.existing.ownedDuplicate)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.existing.actions.editOwned }),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
  });

  it("R26 P14 gathers a pair warning and a lineage cycle from the server in one alert with one checkbox", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
    queueCreateReplies(ruleReply("warning", RULE_FINDINGS.pairWarningAndCycle));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(CIRI);
    await tickConfirmation();
    await userEvent.click(createButton());
    await screen.findByText(RULE_REASONS.ancestryCycle);

    const alert = within(ruleNotice("warning")).getByRole("alert");
    expect(
      within(alert)
        .getAllByRole("strong")
        .map((title) => title.textContent),
    ).toEqual([PAIR_RULES.titles.geraltFatherOfCiri, CREATE_TYPES.ancestry.option]);
    expect(
      within(alert)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([RULE_REASONS.ancestryCycle]);
    expect(screen.getAllByRole("checkbox", { name: ruleCopy.confirm })).toHaveLength(1);
  });

  it("R26 P14 replaces a confirmed pre-check with the server warnings, focuses their heading and asks again", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
    queueCreateReplies(ruleReply("warning", RULE_FINDINGS.pairWarningAndCycle));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(CIRI);
    await tickConfirmation();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: ruleCopy.warning.title })).toHaveFocus(),
    );
    expect(confirmationBox()).not.toBeChecked();
    expect(createButton()).toHaveAttribute("aria-disabled", "true");
    expect(createBodies()).toEqual([expect.objectContaining({ confirmWarnings: true })]);
  });

  it("R26 P14 re-sends once with the warnings confirmed after the author ticks the server warning", async () => {
    queueCreateReplies(ruleReply("warning", RULE_FINDINGS.lineageCycle));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(GERALT);
    await userEvent.click(createButton());
    await tickConfirmation();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        confirmWarnings: false,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
        type: "ancestor_of",
      }),
      expect.objectContaining({
        confirmWarnings: true,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
        type: "ancestor_of",
      }),
    ]);
  });

  it("R26 refuses a server block in an alert with no checkbox and sends nothing on another Create", async () => {
    queueCreateReplies(ruleReply("conflict", RULE_FINDINGS.siblingsUnderParent));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseSiblings();
    await userEvent.click(createButton());
    const notice = await findRuleNotice("block");
    expect(within(notice).getByRole("alert")).toBeInTheDocument();
    expect(within(notice).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(createButton()).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(within(notice).getByRole("heading", { name: ruleCopy.block.title })).toHaveFocus(),
    );
    expect(createBodies()).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("R26 names neither type for a server finding about a relationship whose type is hidden", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.maskedRelationship));
    queueCreateReplies(ruleReply("conflict", RULE_FINDINGS.hiddenRelationship));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseSiblings();
    await userEvent.click(createButton());

    const items = within(await findRuleNotice("block")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([RULE_REASONS.hiddenBlock]);
  });

  it("R26 shows a reason repeated by several server warnings once, with one checkbox", async () => {
    queueCreateReplies(ruleReply("warning", RULE_FINDINGS.hiddenWarnings));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseSiblings();
    await userEvent.click(createButton());

    const notice = await findRuleNotice("warning");
    expect(
      within(notice)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([RULE_REASONS.hiddenWarning]);
    expect(within(notice).getAllByRole("checkbox", { name: ruleCopy.confirm })).toHaveLength(1);
  });

  it("P14 keeps the server warning after a pure swap of the two cards", async () => {
    queueCreateReplies(ruleReply("warning", RULE_FINDINGS.lineageCycle));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(GERALT);
    await userEvent.click(createButton());
    await findRuleNotice("warning");
    await userEvent.click(screen.getByRole("button", { name: editor.participants.swap }));
    await tickConfirmation();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        confirmWarnings: false,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
      }),
      expect.objectContaining({
        confirmWarnings: true,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
      }),
    ]);
  });

  it("R26 P14 drops the server warning and its tick after the direction goes there and back", async () => {
    queueCreateReplies(ruleReply("warning", RULE_FINDINGS.lineageCycle));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(GERALT);
    await userEvent.click(createButton());
    await tickConfirmation();
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.ancestry });
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.ancestry });

    expect(screen.queryByRole("checkbox", { name: ruleCopy.confirm })).not.toBeInTheDocument();
    await submitAndWaitForClose(onClose);
    expect(createBodies()).toEqual([
      expect.objectContaining({ confirmWarnings: false }),
      expect.objectContaining({
        confirmWarnings: false,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
      }),
    ]);
  });

  it("R26 drops the server warning once another type is chosen", async () => {
    queueCreateReplies(ruleReply("warning", RULE_FINDINGS.lineageCycle));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(GERALT);
    await userEvent.click(createButton());
    expect(await findRuleNotice("warning")).toHaveTextContent(RULE_REASONS.ancestryCycle);
    await pickType(CREATE_TYPES.siblings);

    expect(screen.queryByRole("region", { name: ruleCopy.warning.title })).not.toBeInTheDocument();
  });

  it("R27 keeps everything entered and sends nothing again when the save result is unknown", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.serverError, 500));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await enterDetails();
    await userEvent.click(createButton());

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(createButton()).toBeDisabled();
    expect(createBodies()).toHaveLength(1);
    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
    expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name);
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: editor.createTitle })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("R27 R42 sends the same relationship again when the author retries a refused save", async () => {
    queueCreateReplies(jsonResponse(SERVER_REPLIES.tooManyRequests, 429));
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
  it("E2.1 heads «Додатково для цієї книги» over three sections that all start closed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    expect(
      screen.getByRole("heading", { level: 3, name: editor.details.section }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 4, name: editor.state.section }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 4, name: editor.positions.section }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 4, name: editor.spoilers.section }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: new RegExp(`^${editor.details.section}`) }),
    ).not.toBeInTheDocument();
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("E2.1 keeps the description typed before «Стан і опис» was collapsed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await enterDetails();
    await userEvent.click(stateTrigger());
    await waitFor(() => expect(stateTrigger()).toHaveAttribute("aria-expanded", "false"));
    expect(
      screen.queryByRole("textbox", {
        name: `${editor.state.description} ${editor.state.optional}`,
      }),
    ).not.toBeInTheDocument();
    expect(stateTrigger()).toHaveAccessibleDescription(
      `${copy.statuses.active} · ${editor.state.summaryHasDescription}`,
    );
    await userEvent.click(stateTrigger());

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
  });

  it("E2.1 keeps the details entered before the sections were collapsed and sends them", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await enterDetails();
    await openSection("spoilers");
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.hideType }));
    await userEvent.click(stateTrigger());
    await userEvent.click(spoilersTrigger());
    await waitFor(() => expect(stateTrigger()).toHaveAttribute("aria-expanded", "false"));
    await waitFor(() => expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false"));
    await openSection("state");
    await openSection("spoilers");

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
    expect(screen.getByRole("switch", { name: editor.spoilers.hideType })).toBeChecked();
    await submitAndWaitForClose(onClose);
    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [
          {
            ...CREATE_DEFAULT_BOOK_STATE,
            bookId: BOOK.id,
            description: CREATE_DESCRIPTION,
            isTypeSpoiler: true,
          },
        ],
      }),
    ]);
  });

  it("E2.1 R32 opens only the positions and focuses a page the server rejected", async () => {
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
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("E2.1 R32 opens the collapsed positions and focuses an audio position the form rejects", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await openSection("positions");
    await userEvent.type(introducedPosition("textbox", editor.positions.audio), "abc");
    await userEvent.click(positionsTrigger());
    await waitFor(() => expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false"));
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(introducedPosition("textbox", editor.positions.audio)).toHaveFocus(),
    );
    expect(introducedPosition("textbox", editor.positions.audio)).toHaveAccessibleDescription(
      editor.errors.audioInvalid,
    );
    expect(writeRequests()).toEqual([]);
  });

  it("E2.1 R32 opens the state and focuses the description the server rejected", async () => {
    queueCreateReplies(invalidFieldReply("initialBookStates.0.description"));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await userEvent.click(createButton());

    await waitFor(() => expect(descriptionField()).toHaveFocus());
    expect(descriptionField()).toHaveAccessibleDescription(endingWith(editor.errors.invalidValue));
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("E2.1 R32 opens the state and focuses the status the server rejected", async () => {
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

    await waitFor(() =>
      expect(pairRequests().map((url) => Object.fromEntries(url.searchParams))).toEqual([
        PAIR_REQUEST,
      ]),
    );
    expect(screen.queryByRole("region", { name: existingBlockName })).not.toBeInTheDocument();
  });

  it("E2.2 shows nothing for the pair until its relationships arrive", async () => {
    let answerPair: (response: Response) => void = () => undefined;
    queuePairReplies(
      new Promise<Response>((resolve) => {
        answerPair = resolve;
      }),
    );
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await waitFor(() => expect(pairRequests()).toHaveLength(1));
    expect(screen.queryByRole("region", { name: existingBlockName })).not.toBeInTheDocument();
    answerPair(friendshipPairReply());

    const existing = await screen.findByRole("region", { name: existingSummary(1) });
    expect(within(existing).getByText(EXISTING_TITLES.friendship)).toBeInTheDocument();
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
    await waitFor(() => expect(pairRequests()).toHaveLength(2));
    answerForCiri(jsonResponse(makeRelationshipPage([makeRelationshipListItem()])));
    await pickType(CREATE_TYPES.guardianship);

    expect(screen.queryByRole("region", { name: existingBlockName })).not.toBeInTheDocument();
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
    await expandExisting();

    expect(await within(existingBlock()).findByText(editor.existing.match)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.existing.actions.addBookDetails }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(await findDuplicateNotice()).getByRole("button", {
        name: editor.existing.actions.openDetails,
      }),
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
    queuePairReplies(friendshipPairReply());
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await expandExisting();

    expect(
      await within(existingBlock()).findByText(EXISTING_TITLES.friendship),
    ).toBeInTheDocument();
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
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.distrust });
    await expandExisting();
    expect(await within(existingBlock()).findByText(copy.types.distrusts)).toBeInTheDocument();
    expect(within(existingBlock()).queryByText(editor.existing.match)).not.toBeInTheDocument();
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.distrust });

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
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });
    await userEvent.click(
      await within(await findDuplicateNotice()).findByRole("button", {
        name: editor.existing.actions.addBookDetails,
      }),
    );

    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    expect(await screen.findByText(editor.book.noState)).toBeInTheDocument();
    expect(combobox(editor.book.label)).toHaveTextContent(SECOND_BOOK.title);
  });

  it("asks before the editor when the existing relationship holds a hidden description", async () => {
    queuePairReplies(
      jsonResponse(
        makeRelationshipPage([
          makeRelationshipListItem({
            bookSummaries: [
              makeRelationshipBookState({ description: null, descriptionHidden: true }),
            ],
            effectiveState: null,
            relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
          }),
        ]),
      ),
    );
    await renderCreateFromAuthoring(CREATE_CONTEXTS.globalCharacter);

    await chooseBook(SECOND_BOOK.title);
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
    await pickType(CREATE_TYPES.guardianship);
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });
    await userEvent.click(
      await within(await findDuplicateNotice()).findByRole("button", {
        name: editor.existing.actions.addBookDetails,
      }),
    );

    const boundary = await screen.findByRole("alertdialog", {
      name: messages.common.spoiler.editBoundary.title,
    });
    expect(screen.queryByRole("dialog", { name: editor.editTitle })).not.toBeInTheDocument();
    expect(
      getRequests().some((url) => url.pathname.endsWith(`/${EXISTING_IDS.conflict}/edit`)),
    ).toBe(false);

    await userEvent.click(
      within(boundary).getByRole("button", { name: messages.common.spoiler.editBoundary.confirm }),
    );

    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
  });

  describe("when the reader's list left out saved details of the chosen book", () => {
    const boundaryCopy = messages.common.spoiler.editBoundary;
    const savedDescription = "Цірі стає відьмачкою.";

    async function openSavedDetails({ isDescriptionHidden }: { isDescriptionHidden: boolean }) {
      respondToEditable(
        makeEditableRelationship({
          bookStates: [
            makeEditableBookState({
              bookId: SECOND_BOOK.id,
              description: savedDescription,
              relationshipId: EXISTING_IDS.conflict,
            }),
          ],
          id: EXISTING_IDS.conflict,
        }),
      );
      queuePairReplies(
        pairReplyOf(
          makeRelationshipListItem({
            bookSummaries: isDescriptionHidden
              ? [makeRelationshipBookState({ description: null, descriptionHidden: true })]
              : [],
            effectiveState: null,
            relationship: makeRelationshipEdge({ id: EXISTING_IDS.conflict }),
          }),
        ),
      );
      await renderCreateFromAuthoring(CREATE_CONTEXTS.globalCharacter);
      await chooseBook(SECOND_BOOK.title);
      await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
      await pickType(CREATE_TYPES.guardianship);
      await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });
      await userEvent.click(
        await within(await findDuplicateNotice()).findByRole("button", {
          name: editor.existing.actions.addBookDetails,
        }),
      );
      return screen.findByRole("alertdialog", { name: boundaryCopy.title });
    }

    it("asks inside the editor and shows nothing of the record before the answer", async () => {
      const boundary = await openSavedDetails({ isDescriptionHidden: false });

      expect(document.body).not.toHaveTextContent(editor.state.summaryHasDescription);
      expect(document.body).not.toHaveTextContent(savedDescription);
      expect(document.body).not.toHaveTextContent(editor.book.detailsTitle);

      await userEvent.click(within(boundary).getByRole("button", { name: boundaryCopy.confirm }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      await openSection("state");

      expect(descriptionField()).toHaveValue(savedDescription);
    });

    it("closes the editor when the reader declines", async () => {
      const boundary = await openSavedDetails({ isDescriptionHidden: false });

      await userEvent.click(
        within(boundary).getByRole("button", { name: messages.common.confirmation.cancel }),
      );

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() =>
        expect(screen.getByRole("button", { name: copy.toolbar.create })).toHaveFocus(),
      );
    });

    it("does not ask again after the prompt before the editor was confirmed", async () => {
      const boundary = await openSavedDetails({ isDescriptionHidden: true });

      await userEvent.click(within(boundary).getByRole("button", { name: boundaryCopy.confirm }));

      expect(await screen.findByText(editor.book.detailsTitle)).toBeInTheDocument();
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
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
    await waitFor(() => expect(pairRequests()).toHaveLength(1));
    expect(screen.queryByRole("region", { name: existingBlockName })).not.toBeInTheDocument();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
    await userEvent.click(createButton());

    await expandExisting();
    expect(within(existingBlock()).getByText(editor.existing.match)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: editor.existing.actions.openDetails }),
      ).toHaveLength(1);
      expect(
        within(existingBlock()).queryByRole("button", {
          name: editor.existing.actions.openDetails,
        }),
      ).not.toBeInTheDocument();
    });
    expect(combobox(editor.type.label)).toHaveAccessibleDescription(editor.errors.duplicateCreate);
    expect(screen.queryByText(editor.existing.ownedDuplicate)).not.toBeInTheDocument();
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
    await waitFor(() => expect(pairRequests()).toHaveLength(1));
    await userEvent.click(createButton());
    await expandExisting();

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
    expect(screen.queryByText(editor.existing.ownedDuplicate)).not.toBeInTheDocument();
  });

  it("M14 W84 W85 offers to open the existing record when no listed relationship matches", async () => {
    await reachOwnedDuplicate();

    expect(screen.getByText(editor.existing.ownedDuplicate)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: editor.existing.actions.editOwned }),
    ).toBeInTheDocument();
  });

  it("M14 W47 looks up the owned record first, asks before opening it and opens nothing on cancel", async () => {
    const lookups = serveOwnedLookup([makeEditableRelationship({ id: EXISTING_IDS.conflict })]);
    const openOwned = await reachOwnedDuplicate();

    await userEvent.click(openOwned);
    const consent = await screen.findByRole("alertdialog", { name: copy.owner.manage });
    expect(lookups).toHaveLength(1);
    expect(consent).toHaveTextContent(copy.owner.consent);
    await userEvent.click(
      within(consent).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(openOwned).toHaveFocus());
    expect(screen.queryByRole("dialog", { name: editor.editTitle })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: editor.createTitle })).toBeInTheDocument();
  });

  it("M14 looks up the owned record by pair and type and opens it in the editor after consent", async () => {
    respondToEditable(makeEditableRelationship({ id: EXISTING_IDS.conflict }));
    const lookups = serveOwnedLookup([makeEditableRelationship({ id: EXISTING_IDS.conflict })]);
    const openOwned = await reachOwnedDuplicate();

    await userEvent.click(openOwned);
    const consent = await screen.findByRole("alertdialog", { name: copy.owner.manage });
    await userEvent.click(within(consent).getByRole("button", { name: copy.owner.confirm }));

    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
    expect(lookups).toHaveLength(1);
    const [lookup] = lookups;
    expect(
      [
        lookup?.searchParams.get("characterId"),
        lookup?.searchParams.get("otherCharacterId"),
      ].sort(),
    ).toEqual([GERALT.id, CIRI.id].sort());
    expect(lookup?.searchParams.getAll("relationshipTypes")).toContain("guardian_of");
  });

  it("M14 W100 keeps the editor and the draft and asks nothing when no owned record matches", async () => {
    const lookups = serveOwnedLookup([]);
    const openOwned = await reachOwnedDuplicate();

    await userEvent.click(openOwned);

    expect(await screen.findByText(copy.owner.lookupError)).toBeInTheDocument();
    expect(lookups).toHaveLength(1);
    expect(screen.queryByRole("alertdialog", { name: copy.owner.manage })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: editor.createTitle })).toBeInTheDocument();
    expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name);
    expect(createBodies()).toHaveLength(1);
  });

  it("M14 keeps the editor, says the lookup failed and focuses the button again when the lookup errors", async () => {
    const lookups = serveOwnedLookup([], 500);
    const openOwned = await reachOwnedDuplicate();

    await userEvent.click(openOwned);

    expect(await screen.findByText(copy.owner.lookupError)).toBeInTheDocument();
    expect(lookups).toHaveLength(1);
    await waitFor(() => expect(openOwned).toHaveFocus());
    expect(screen.queryByRole("alertdialog", { name: copy.owner.manage })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: editor.createTitle })).toBeInTheDocument();
    expect(combobox(editor.participants.target)).toHaveTextContent(CIRI.name);
  });

  it("D2 shows the duplicate message with an action that opens the match once the role matches", async () => {
    const { onOpenDetails } = await chooseMatchedGuardianship();

    expect(within(duplicateNotice()).getByRole("alert")).toHaveTextContent(
      editor.existing.duplicateReason,
    );
    expect(
      within(duplicateNotice()).queryByText(editor.existing.duplicateHint),
    ).not.toBeInTheDocument();
    await userEvent.click(openExistingButton());

    await waitFor(() =>
      expect(onOpenDetails).toHaveBeenCalledWith({
        bookId: BOOK.id,
        relationshipId: EXISTING_IDS.conflict,
        returnFocusTo: screen.getByRole("button", { name: copy.toolbar.create }),
      }),
    );
  });

  it("D2 keeps Create inactive with the duplicate message as its reason on a known match", async () => {
    await chooseMatchedGuardianship();

    expect(createButton()).toHaveAttribute("aria-disabled", "true");
    expect(createButton()).toBeEnabled();
    expect(createButton()).toHaveAccessibleDescription(editor.existing.duplicateReason);
  });

  it("D2 sends nothing on Create over a known match and moves focus to the duplicate message", async () => {
    await chooseMatchedGuardianship();

    await userEvent.click(createButton());

    await waitFor(() =>
      expect(screen.getByRole("group", { name: editor.existing.duplicateTitle })).toHaveFocus(),
    );
    expect(writeRequests()).toEqual([]);
  });

  it("D2 clears the duplicate message once the author picks another character", async () => {
    await chooseMatchedGuardianship();

    await pickParticipant({ name: YENNEFER.name, slot: editor.participants.target });
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });
    await waitFor(() => expect(pairRequests()).toHaveLength(2));

    expect(
      screen.queryByRole("group", { name: editor.existing.duplicateTitle }),
    ).not.toBeInTheDocument();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
  });

  it("D2 clears the duplicate message for the other role and shows it again for the matching one", async () => {
    await chooseMatchedGuardianship();

    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship });
    expect(
      screen.queryByRole("group", { name: editor.existing.duplicateTitle }),
    ).not.toBeInTheDocument();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.guardianship });

    expect(within(duplicateNotice()).getByRole("alert")).toHaveTextContent(
      editor.existing.duplicateReason,
    );
  });

  it.each(PAIR_IN_BOOK_CONTEXTS)(
    "A1 E2.2 leaves the context book out of the pair request in $case",
    async ({ choosePair, context }) => {
      renderCreate(context);

      await choosePair();

      await waitFor(() =>
        expect(pairRequests().map((url) => Object.fromEntries(url.searchParams))).toEqual([
          PAIR_REQUEST,
        ]),
      );
      expect(screen.queryByRole("region", { name: existingBlockName })).not.toBeInTheDocument();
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
      await within(await findDuplicateNotice()).findByRole("button", {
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
      await within(await findDuplicateNotice()).findByRole("button", {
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
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.guardianship });
    await userEvent.click(
      await within(await findDuplicateNotice()).findByRole("button", {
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
    let answerPair: (response: Response) => void = () => undefined;
    queuePairReplies(
      new Promise<Response>((resolve) => {
        answerPair = resolve;
      }),
    );
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await waitFor(() => expect(pairRequests()).toHaveLength(1));
    const status = pairStatusRegion();
    expect(status).toHaveClass("sr-only");
    expect(status).toBeEmptyDOMElement();
    answerPair(jsonResponse(SERVER_REPLIES.serverError, 500));

    await waitFor(() => expect(status).toHaveTextContent(editor.existing.error));
    expect(existingRetryButton()).toBeInTheDocument();
    expect(
      within(status).queryByRole("button", { name: messages.common.retry }),
    ).not.toBeInTheDocument();
  });

  it("E2.2 keeps a busy Retry focused and ignores presses while the pair loads again", async () => {
    queuePairReplies(
      jsonResponse(SERVER_REPLIES.serverError, 500),
      new Promise<Response>(() => undefined),
    );
    renderCreate(CREATE_CONTEXTS.book);
    await chooseBothParticipants();
    await waitFor(() => expect(pairStatusRegion()).toHaveTextContent(editor.existing.error));
    existingRetryButton().focus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(existingRetryButton()).toHaveAttribute("aria-busy", "true"));
    await userEvent.keyboard("{Enter}");

    const retry = existingRetryButton();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAttribute("aria-busy", "true");
    expect(retry).not.toBeDisabled();
    expect(retry).toHaveFocus();
    expect(pairStatusRegion()).toHaveTextContent(messages.common.loading);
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
    await waitFor(() => expect(pairStatusRegion()).toHaveTextContent(editor.existing.error));
    const retry = existingRetryButton();
    retry.focus();

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    answerRetry(jsonResponse(SERVER_REPLIES.serverError, 500));

    await waitFor(() => expect(retry).not.toHaveAttribute("aria-busy"));
    expect(pairStatusRegion()).toHaveTextContent(editor.existing.error);
    expect(retry).toHaveFocus();
    expect(retry).not.toHaveAttribute("aria-disabled", "true");
  });

  it("E2.2 asks for the pair again on Retry and moves focus to the block heading on success", async () => {
    queuePairReplies(jsonResponse(SERVER_REPLIES.serverError, 500), friendshipPairReply());
    renderCreate(CREATE_CONTEXTS.book);
    await chooseBothParticipants();
    await waitFor(() => expect(pairStatusRegion()).toHaveTextContent(editor.existing.error));

    await userEvent.click(existingRetryButton());

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: existingSummary(1) })).toHaveFocus(),
    );
    expect(within(existingBlock()).getByText(EXISTING_TITLES.friendship)).toBeInTheDocument();
    expect(
      within(existingBlock()).queryByRole("button", { name: messages.common.retry }),
    ).not.toBeInTheDocument();
    expect(pairRequests().map((url) => Object.fromEntries(url.searchParams))).toEqual([
      PAIR_REQUEST,
      PAIR_REQUEST,
    ]);
  });

  it("E2.2 moves focus to the type and reports no relationships when Retry finds none", async () => {
    queuePairReplies(
      jsonResponse(SERVER_REPLIES.serverError, 500),
      jsonResponse(makeRelationshipPage([])),
    );
    renderCreate(CREATE_CONTEXTS.book);
    await chooseBothParticipants();
    await waitFor(() => expect(pairStatusRegion()).toHaveTextContent(editor.existing.error));

    await userEvent.click(existingRetryButton());

    await waitFor(() => expect(combobox(editor.type.label)).toHaveFocus());
    expect(pairStatusRegion()).toHaveTextContent(editor.existing.none);
    expect(screen.queryByRole("region", { name: existingBlockName })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.common.retry })).not.toBeInTheDocument();
  });
});

describe("RelationshipEditorDialog create: pair rules", () => {
  it("blocks siblings over a biological parenthood with the related pair and its reason in an alert", async () => {
    await chooseSiblingsOverParenthood();

    const alert = within(ruleNotice("block")).getByRole("alert");
    expect(
      within(alert)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([RULE_REASONS.siblingsUnderFather]);
    expect(screen.queryByRole("checkbox", { name: ruleCopy.confirm })).not.toBeInTheDocument();
  });

  it("keeps Create inactive with the block reason as its description", async () => {
    await chooseSiblingsOverParenthood();

    expect(createButton()).toHaveAttribute("aria-disabled", "true");
    expect(createButton()).toBeEnabled();
    expect(createButton()).toHaveAccessibleDescription(RULE_REASONS.siblingsUnderFather);
  });

  it("sends nothing on Create over a block and moves focus to the notice heading", async () => {
    await chooseSiblingsOverParenthood();

    await userEvent.click(createButton());

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: ruleCopy.block.title })).toHaveFocus(),
    );
    expect(writeRequests()).toEqual([]);
  });

  it("shows only the block when the pair also brings a warning, with no checkbox", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood, RULE_PAIR_ITEMS.stepParenthood));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseSiblings();

    expect(await findRuleNotice("block")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: ruleCopy.warning.title })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: ruleCopy.confirm })).not.toBeInTheDocument();
  });

  it("warns about half siblings of a biological parent in a status with one unticked checkbox", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
    renderCreate(CREATE_CONTEXTS.book);
    const ruleStatus = pairStatusRegion();
    expect(ruleStatus).toBeEmptyDOMElement();

    await chooseBothParticipants();
    await pickType(PAIR_RULES.halfSiblings);

    const notice = await findRuleNotice("warning");
    expect(ruleStatus).toHaveTextContent(ruleCopy.warning.title);
    expect(
      within(notice)
        .getAllByRole("strong")
        .map((title) => title.textContent),
    ).toEqual([PAIR_RULES.titles.geraltFatherOfCiri, PAIR_RULES.halfSiblings.option]);
    expect(within(notice).getByRole("checkbox", { name: ruleCopy.confirm })).not.toBeChecked();
    expect(screen.getAllByRole("checkbox", { name: ruleCopy.confirm })).toHaveLength(1);
  });

  it("keeps Create inactive and described by the confirmation label while the warning is unticked", async () => {
    await chooseHalfSiblingsBesideParenthood();

    expect(createButton()).toHaveAttribute("aria-disabled", "true");
    expect(createButton()).toBeEnabled();
    expect(createButton()).toHaveAccessibleDescription(ruleCopy.confirm);
  });

  it("sends nothing on Create over an unticked warning and moves focus to the checkbox", async () => {
    await chooseHalfSiblingsBesideParenthood();

    await userEvent.click(createButton());

    await waitFor(() => expect(confirmationBox()).toHaveFocus());
    expect(writeRequests()).toEqual([]);
  });

  it("sends nothing on ticking the warning and makes Create active", async () => {
    await chooseHalfSiblingsBesideParenthood();

    await tickConfirmation();

    expect(confirmationBox()).toBeChecked();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
    expect(writeRequests()).toEqual([]);
  });

  it("sends exactly one request confirming the warnings once the author ticks the warning and creates", async () => {
    const { onClose } = await chooseHalfSiblingsBesideParenthood();

    await tickConfirmation();
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({ confirmWarnings: true, type: "half_sibling_of" }),
    ]);
  });

  it("hints that an ancestor in the parent's direction is redundant and offers no checkbox", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
    renderCreate(CREATE_CONTEXTS.book);
    const ruleStatus = pairStatusRegion();
    expect(ruleStatus).toBeEmptyDOMElement();

    await chooseAncestry(GERALT);

    const notice = await findRuleNotice("info");
    expect(ruleStatus).toHaveTextContent(ruleCopy.info.title);
    expect(within(notice).getByText(RULE_REASONS.ancestryRedundant)).toBeInTheDocument();
    expect(within(notice).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
  });

  it("creates over an info hint without confirming warnings", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(GERALT);
    await findRuleNotice("info");
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        confirmWarnings: false,
        sourceCharacterId: GERALT.id,
        targetCharacterId: CIRI.id,
        type: "ancestor_of",
      }),
    ]);
  });

  it("leaves a pair relationship with a hidden type out of the pre-check", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.hiddenParenthood));
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseSiblings();
    await screen.findByRole("region", { name: existingSummary(1) });

    expect(screen.queryByRole("region", { name: ruleCopy.block.title })).not.toBeInTheDocument();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
    await submitAndWaitForClose(onClose);
    expect(createBodies()).toEqual([
      expect.objectContaining({ confirmWarnings: false, type: "sibling_of" }),
    ]);
  });

  it("shows the duplicate message with the edit hint instead of a rule block when the same relationship exists", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood, RULE_PAIR_ITEMS.siblings));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseSiblings();

    const notice = await findDuplicateNotice();
    expect(within(notice).getByText(editor.existing.duplicateReason)).toBeInTheDocument();
    expect(within(notice).getByText(editor.existing.duplicateHint)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: ruleCopy.block.title })).not.toBeInTheDocument();
    expect(createButton()).toHaveAccessibleDescription(editor.existing.duplicateReason);
  });
});

describe("RelationshipEditorDialog create: submit gate", () => {
  it.each([
    {
      fill: async () => {
        await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
        await pickType(CREATE_TYPES.friendship);
      },
      missing: "the second character",
    },
    { fill: () => chooseBothParticipants(), missing: "a type" },
    {
      fill: async () => {
        await chooseBothParticipants();
        await startOwnType();
      },
      missing: "an own type name",
    },
  ])(
    "keeps Create inactive yet focusable and described by the incomplete hint without $missing",
    async ({ fill }) => {
      renderCreate(CREATE_CONTEXTS.book);

      await fill();

      expect(createButton()).toHaveAttribute("aria-disabled", "true");
      expect(createButton()).toBeEnabled();
      expect(createButton()).toHaveAccessibleDescription(editor.actions.incompleteHint);
    },
  );

  it("sends nothing on Enter in a field of an incomplete draft and focuses the first missing field", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");
    await userEvent.type(introducedPosition("spinbutton", editor.positions.page), "3{Enter}");

    await waitFor(() => expect(combobox(editor.participants.source)).toHaveFocus());
    expect(combobox(editor.participants.source)).toHaveAccessibleDescription(
      editor.errors.participantRequired,
    );
    expect(writeRequests()).toEqual([]);
  });

  it("sends nothing on Enter in a field over an unticked warning and focuses the checkbox", async () => {
    await chooseHalfSiblingsBesideParenthood();

    await openSection("positions");
    await userEvent.type(introducedPosition("spinbutton", editor.positions.page), "3{Enter}");

    await waitFor(() => expect(confirmationBox()).toHaveFocus());
    expect(writeRequests()).toEqual([]);
  });
});

describe("RelationshipEditorDialog create: warning confirmation", () => {
  it("unticks the warning after the role goes to the other character and back", async () => {
    queuePairReplies(pairReplyOf(RULE_PAIR_ITEMS.parenthood));
    renderCreate(CREATE_CONTEXTS.book);

    await chooseAncestry(CIRI);
    await tickConfirmation();
    await pickRole({ name: GERALT.name, question: CREATE_QUESTIONS.ancestry });
    await findRuleNotice("info");
    await pickRole({ name: CIRI.name, question: CREATE_QUESTIONS.ancestry });

    expect(await findConfirmation()).not.toBeChecked();
    expect(createButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("unticks the warning after another type is chosen and the warned type comes back", async () => {
    await chooseHalfSiblingsBesideParenthood();

    await tickConfirmation();
    await pickType(CREATE_TYPES.friendship);
    await pickType(PAIR_RULES.halfSiblings);

    expect(await findConfirmation()).not.toBeChecked();
  });

  it("unticks the warning after the second character changes and comes back", async () => {
    queuePairReplies(
      pairReplyOf(RULE_PAIR_ITEMS.parenthood),
      pairReplyOf(),
      pairReplyOf(RULE_PAIR_ITEMS.parenthood),
    );
    renderCreate(CREATE_CONTEXTS.book);

    await chooseBothParticipants();
    await pickType(PAIR_RULES.halfSiblings);
    await tickConfirmation();
    await pickParticipant({ name: YENNEFER.name, slot: editor.participants.target });
    await waitFor(() => expect(pairRequests()).toHaveLength(2));
    await pickParticipant({ name: CIRI.name, slot: editor.participants.target });

    expect(await findConfirmation()).not.toBeChecked();
  });

  it("keeps the tick after a details row is opened and closed", async () => {
    await chooseHalfSiblingsBesideParenthood();

    await tickConfirmation();
    await openSection("state");
    await userEvent.click(stateTrigger());
    await waitFor(() => expect(stateTrigger()).toHaveAttribute("aria-expanded", "false"));

    expect(confirmationBox()).toBeChecked();
    expect(createButton()).not.toHaveAttribute("aria-disabled");
  });

  it("keeps the tick after the existing relationships are expanded", async () => {
    await chooseHalfSiblingsBesideParenthood();

    await tickConfirmation();
    await expandExisting();

    expect(screen.getByRole("button", { name: editor.existing.hideAll })).toBeInTheDocument();
    expect(confirmationBox()).toBeChecked();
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

  it("M14 W82 W83 confirms a whole-hidden relationship as a saved record with a manage action", async () => {
    queueCreateReplies(jsonResponse(makeEditableRelationship({ id: EXISTING_IDS.created }), 201));
    respondToEditable(makeEditableRelationship({ id: EXISTING_IDS.created }));
    await renderCreateFromAuthoring(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await openSection("spoilers");
    await userEvent.click(screen.getByRole("switch", { name: editor.spoilers.relationship }));
    await userEvent.click(createButton());
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

    expect(toast.success).toHaveBeenCalledWith(copy.toast.saved, {
      action: { label: copy.toast.manageRecord, onClick: expect.any(Function) },
    });
    expect(toast.success).not.toHaveBeenCalledWith(copy.toast.created, expect.anything());
    const action = lastToastAction();
    renderWithProviders(
      <button onClick={action.onClick} type="button">
        {action.label}
      </button>,
    );
    await userEvent.click(screen.getByRole("button", { name: copy.toast.manageRecord }));
    expect(await screen.findByRole("dialog", { name: editor.editTitle })).toBeInTheDocument();
  });

  it("E3.4 announces the created relationship without an action when nothing can open it", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await submitAndWaitForClose(onClose);

    expect(toast.success).toHaveBeenCalledWith(copy.toast.created, undefined);
  });
});
