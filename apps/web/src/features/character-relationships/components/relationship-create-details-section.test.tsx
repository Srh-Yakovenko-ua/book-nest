import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { screen, userEvent, waitFor, within } from "@/test-utils";

import {
  CREATE_BOOKS,
  CREATE_CONTEXTS,
  CREATE_DEFAULT_BOOK_STATE,
  CREATE_DESCRIPTION,
  CREATE_PEOPLE,
  createBodies,
  createButton,
  descriptionField,
  endingWith,
  installCreateApi,
  jsonResponse,
  pickParticipant,
  positionsTrigger,
  queueCreateReplies,
  renderCreate,
  spoilersTrigger,
  submitAndWaitForClose,
  writeRequests,
} from "./relationship-create-form.fixtures";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const copy = messages.relationships;
const editor = copy.editor;

const BOOK = CREATE_BOOKS.first;
const { ciri: CIRI, geralt: GERALT } = CREATE_PEOPLE;

const SECRET_STATUS_HINT = editor.state.statusHint.replace("{secret}", copy.statuses.hidden);

const translatePairTitle = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.pairTitles",
});

const FRIENDSHIP_TITLE = translatePairTitle("friend_of", { first: "other", second: "other" });

const FRIENDSHIP_SUMMARY = editor.role.pairSummary
  .replace("{first}", GERALT.name)
  .replace("{second}", CIRI.name)
  .replace("{title}", FRIENDSHIP_TITLE.toLocaleLowerCase("uk"));

const SHOWN_TEXT = { ignore: "[aria-live]" } as const;

const ENDING_INPUT = { chapter: "12", invalidAudio: "abc" } as const;

const DESCRIPTION_COUNTER = { empty: "0/5000", fiveLetters: "5/5000" } as const;

const SPOILER_SUMMARIES = [
  { expected: editor.spoilers.summaryNone, switches: [] },
  { expected: editor.spoilers.summaryType, switches: [editor.spoilers.type] },
  { expected: editor.spoilers.summaryDescription, switches: [editor.spoilers.description] },
  {
    expected: editor.spoilers.summaryTypeAndDescription,
    switches: [editor.spoilers.type, editor.spoilers.description],
  },
  {
    expected: editor.spoilers.summaryWholeRelationship,
    switches: [editor.spoilers.type, editor.spoilers.description, editor.spoilers.relationship],
  },
] as const;

const SPOILER_TOGGLES = [
  {
    expected: {
      hideRelationshipAsSpoiler: false,
      isDescriptionSpoiler: false,
      isTypeSpoiler: true,
    },
    label: editor.spoilers.type,
  },
  {
    expected: {
      hideRelationshipAsSpoiler: false,
      isDescriptionSpoiler: true,
      isTypeSpoiler: false,
    },
    label: editor.spoilers.description,
  },
  {
    expected: {
      hideRelationshipAsSpoiler: true,
      isDescriptionSpoiler: false,
      isTypeSpoiler: false,
    },
    label: editor.spoilers.relationship,
  },
] as const;

function addEndingButton(): HTMLElement {
  return screen.getByRole("button", { name: editor.positions.addEnded });
}

function beginningField(role: "spinbutton" | "textbox", name: string): HTMLElement {
  return within(screen.getByRole("group", { name: editor.positions.introduced })).getByRole(role, {
    name,
  });
}

async function chooseFriendship() {
  await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
  await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
  await userEvent.click(screen.getByRole("combobox", { name: editor.type.label }));
  await userEvent.type(screen.getByPlaceholderText(editor.type.search), copy.types.friend_of);
  await userEvent.click(await screen.findByRole("option", { name: copy.types.friend_of }));
}

function detailsTrigger(): HTMLElement {
  return screen.getByRole("button", { name: editor.details.section });
}

function endingField(role: "spinbutton" | "textbox", name: string): HTMLElement {
  return within(screen.getByRole("group", { name: editor.positions.ended })).getByRole(role, {
    name,
  });
}

function spoilerSwitch(name: string): HTMLElement {
  return screen.getByRole("switch", { name });
}

function stateTrigger(): HTMLElement {
  return screen.getByRole("button", { name: editor.state.section });
}

function statusChip(name: string): HTMLElement {
  return within(screen.getByRole("radiogroup", { name: editor.state.status })).getByRole("radio", {
    name,
  });
}

beforeEach(() => {
  installCreateApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RelationshipCreateDetailsSection opening", () => {
  it("D8 keeps «Додатково для цієї книги» collapsed under its name alone", () => {
    renderCreate(CREATE_CONTEXTS.book);

    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("radiogroup", { name: editor.state.status })).not.toBeInTheDocument();
  });

  it("D7 opens with the state and description open and the positions and spoilers closed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());

    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("group", { name: editor.positions.introduced }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("S01 R15 opens on an active status, no strength and an empty description", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());

    expect(statusChip(copy.statuses.active)).toBeChecked();
    expect(
      within(screen.getByRole("radiogroup", { name: editor.state.intensity })).getByRole("radio", {
        name: editor.state.intensityNone,
      }),
    ).toBeChecked();
    expect(descriptionField()).toHaveValue("");
  });

  it("R28 keeps the description after «Стан і опис» is collapsed and opened again", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
    await userEvent.click(stateTrigger());
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(stateTrigger());

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
  });

  it("R28 S09 keeps the filled details and the opened sections after the details are collapsed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
    await userEvent.click(spoilersTrigger());
    await userEvent.click(detailsTrigger());
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    await userEvent.click(detailsTrigger());

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(writeRequests()).toEqual([]);
  });
});

describe("RelationshipCreateDetailsSection status", () => {
  it.each(Object.values(copy.statuses))(
    "labels the status for this book and explains the secret status as a plot fact while «%s» is chosen",
    async (status) => {
      renderCreate(CREATE_CONTEXTS.book);

      await userEvent.click(detailsTrigger());
      await userEvent.click(statusChip(status));

      expect(statusChip(status)).toBeChecked();
      expect(screen.getByText(SECRET_STATUS_HINT)).toBeInTheDocument();
    },
  );

  it("R21 S07 saves the secret status with every spoiler flag left off", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(statusChip(copy.statuses.hidden));
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [{ ...CREATE_DEFAULT_BOOK_STATE, bookId: BOOK.id, status: "hidden" }],
      }),
    ]);
  });
});

describe("RelationshipCreateDetailsSection description", () => {
  it("S03 counts the description against its 5000 character limit", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    expect(descriptionField()).toHaveAccessibleDescription(DESCRIPTION_COUNTER.empty);
    await userEvent.type(descriptionField(), "Друзі");

    expect(descriptionField()).toHaveAccessibleDescription(DESCRIPTION_COUNTER.fiveLetters);
  });

  it("S03 sends the description trimmed", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.type(descriptionField(), `  ${CREATE_DESCRIPTION}  `);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [expect.objectContaining({ description: CREATE_DESCRIPTION })],
      }),
    ]);
  });
});

describe("RelationshipCreateDetailsSection positions", () => {
  it("names the section after the book positions and describes the beginning as a place in the book", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());

    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("group", { name: editor.positions.introduced }),
    ).toHaveAccessibleDescription(editor.positions.introducedHint);
  });

  it("shows the beginning first and keeps the ending behind «Додати завершення»", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());

    expect(screen.getByRole("group", { name: editor.positions.introduced })).toBeInTheDocument();
    expect(addEndingButton()).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: editor.positions.ended })).not.toBeInTheDocument();
  });

  it("adds the ending, described as a place in the book, once «Додати завершення» is pressed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());
    await userEvent.click(addEndingButton());

    expect(screen.getByRole("group", { name: editor.positions.ended })).toHaveAccessibleDescription(
      editor.positions.endedHint,
    );
    expect(
      screen.queryByRole("button", { name: editor.positions.addEnded }),
    ).not.toBeInTheDocument();
  });

  it("moves the focus to the ending chapter once «Додати завершення» is pressed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());
    await userEvent.click(addEndingButton());

    await waitFor(() => expect(endingField("textbox", editor.positions.chapter)).toHaveFocus());
  });

  it("S04 shows the ending at once when the status turns ended", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(statusChip(copy.statuses.ended));

    expect(screen.getByRole("group", { name: editor.positions.ended })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.positions.addEnded }),
    ).not.toBeInTheDocument();
  });

  it("R28 keeps a filled ending in view after the positions are collapsed and opened again", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());
    await userEvent.click(addEndingButton());
    await userEvent.type(endingField("textbox", editor.positions.chapter), ENDING_INPUT.chapter);
    await userEvent.click(positionsTrigger());
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(positionsTrigger());

    expect(endingField("textbox", editor.positions.chapter)).toHaveValue(ENDING_INPUT.chapter);
  });

  it("R20 keeps a filled ending in view after the status goes back to active", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(statusChip(copy.statuses.ended));
    await userEvent.type(endingField("textbox", editor.positions.chapter), ENDING_INPUT.chapter);
    await userEvent.click(statusChip(copy.statuses.active));

    expect(endingField("textbox", editor.positions.chapter)).toHaveValue(ENDING_INPUT.chapter);
  });

  it("S05 recommends a numeric chapter for reading progress", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());

    expect(screen.getByText(editor.positions.chapterHint)).toBeInTheDocument();
  });

  it("S04 S05 R20 opens the positions when the status turns ended and still saves without an ending", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(statusChip(copy.statuses.ended));

    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(editor.state.endedWithoutPositionHint)).toBeInTheDocument();
    await submitAndWaitForClose(onClose);
    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [{ ...CREATE_DEFAULT_BOOK_STATE, bookId: BOOK.id, status: "ended" }],
      }),
    ]);
  });

  it("S04 P1-1 leaves the positions closed by the author closed until the status turns ended again", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(statusChip(copy.statuses.ended));
    await userEvent.click(positionsTrigger());
    await userEvent.click(statusChip(copy.statuses.unknown));
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(statusChip(copy.statuses.ended));

    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
  });

  it("R20 keeps the ending position when the status goes back to active", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(statusChip(copy.statuses.ended));
    await userEvent.type(
      within(screen.getByRole("group", { name: editor.positions.ended })).getByRole("textbox", {
        name: editor.positions.chapter,
      }),
      "12",
    );
    await userEvent.click(statusChip(copy.statuses.active));
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [expect.objectContaining({ endedChapter: "12", status: "active" })],
      }),
    ]);
  });

  it("R18 sends the chapter, page and audio time of the beginning", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());
    await userEvent.type(beginningField("textbox", editor.positions.chapter), "5");
    await userEvent.type(beginningField("spinbutton", editor.positions.page), "120");
    await userEvent.type(beginningField("textbox", editor.positions.audio), "1:05:30");
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [
          expect.objectContaining({
            introducedAudioSeconds: 3930,
            introducedChapter: "5",
            introducedPage: 120,
          }),
        ],
      }),
    ]);
  });

  it("R19 P0-2 reopens the collapsed details and positions and focuses an invalid audio time instead of saving", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());
    await userEvent.type(beginningField("textbox", editor.positions.audio), "abc");
    await userEvent.click(positionsTrigger());
    await userEvent.click(detailsTrigger());
    await userEvent.click(createButton());

    await waitFor(() => expect(beginningField("textbox", editor.positions.audio)).toHaveFocus());
    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(beginningField("textbox", editor.positions.audio)).toHaveAccessibleDescription(
      editor.errors.audioInvalid,
    );
    expect(createBodies()).toEqual([]);
  });

  it("R19 P0-2 reopens the collapsed details and positions and focuses the page the server rejected", async () => {
    queueCreateReplies(
      jsonResponse(
        {
          errorsMessages: [
            { field: "initialBookStates.0.introducedPage", message: "Page is out of range" },
          ],
        },
        400,
      ),
    );
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());
    await userEvent.type(beginningField("spinbutton", editor.positions.page), "120");
    await userEvent.click(positionsTrigger());
    await userEvent.click(detailsTrigger());
    await userEvent.click(createButton());

    await waitFor(() => expect(beginningField("spinbutton", editor.positions.page)).toHaveFocus());
    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(beginningField("spinbutton", editor.positions.page)).toHaveAccessibleDescription(
      editor.errors.invalidValue,
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("R19 reopens the collapsed details and positions with the ending and focuses its invalid audio time", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(positionsTrigger());
    await userEvent.click(addEndingButton());
    await userEvent.type(endingField("textbox", editor.positions.audio), ENDING_INPUT.invalidAudio);
    await userEvent.click(positionsTrigger());
    await userEvent.click(detailsTrigger());
    await userEvent.click(createButton());

    await waitFor(() => expect(endingField("textbox", editor.positions.audio)).toHaveFocus());
    expect(endingField("textbox", editor.positions.audio)).toHaveAccessibleDescription(
      editor.errors.audioInvalid,
    );
    expect(createBodies()).toEqual([]);
  });

  it("R19 shows the ending at once and focuses the ending page the server rejected", async () => {
    queueCreateReplies(
      jsonResponse(
        {
          errorsMessages: [
            { field: "initialBookStates.0.endedPage", message: "Page is out of range" },
          ],
        },
        400,
      ),
    );
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(createButton());

    await waitFor(() => expect(endingField("spinbutton", editor.positions.page)).toHaveFocus());
    expect(endingField("spinbutton", editor.positions.page)).toHaveAccessibleDescription(
      editor.errors.invalidValue,
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("RelationshipCreateDetailsSection spoilers", () => {
  it.each(SPOILER_SUMMARIES)(
    "S06 sums up the spoilers as «$expected» in the header both open and closed",
    async ({ expected, switches }) => {
      renderCreate(CREATE_CONTEXTS.book);

      await userEvent.click(detailsTrigger());
      await userEvent.click(spoilersTrigger());
      for (const name of switches) await userEvent.click(spoilerSwitch(name));
      expect(spoilersTrigger()).toHaveTextContent(endingWith(expected));
      await userEvent.click(spoilersTrigger());

      expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
      expect(spoilersTrigger()).toHaveTextContent(endingWith(expected));
    },
  );

  it("S07 R22 R23 explains every spoiler switch with the approved text", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await userEvent.click(detailsTrigger());
    await userEvent.click(spoilersTrigger());

    expect(spoilerSwitch(editor.spoilers.type)).toHaveAccessibleDescription(
      editor.spoilers.typeHint,
    );
    expect(spoilerSwitch(editor.spoilers.description)).toHaveAccessibleDescription(
      editor.spoilers.descriptionHint,
    );
    expect(spoilerSwitch(editor.spoilers.relationship)).toHaveAccessibleDescription(
      editor.spoilers.relationshipHint,
    );
  });

  it("S02 P1-4 keeps the type in the author summary while the spoilers hide it from readers", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(detailsTrigger());
    await userEvent.click(spoilersTrigger());
    await userEvent.click(spoilerSwitch(editor.spoilers.type));
    await userEvent.click(spoilerSwitch(editor.spoilers.relationship));

    expect(screen.getByText(FRIENDSHIP_SUMMARY, SHOWN_TEXT)).toBeInTheDocument();
  });

  it("R23 opens the collapsed details on a spoiler switch the server rejected and describes it with its hint and the error", async () => {
    queueCreateReplies(
      jsonResponse(
        {
          errorsMessages: [
            { field: "initialBookStates.0.isTypeSpoiler", message: "Spoiler flag is invalid" },
          ],
        },
        400,
      ),
    );
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(createButton());

    await waitFor(() =>
      expect(spoilerSwitch(editor.spoilers.type)).toHaveAttribute("aria-invalid", "true"),
    );
    expect(detailsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(spoilerSwitch(editor.spoilers.type)).toHaveAccessibleDescription(
      `${editor.spoilers.typeHint} ${editor.errors.invalidValue}`,
    );
    expect(screen.getByText(editor.errors.invalidValue)).toHaveRole("alert");
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(SPOILER_TOGGLES)(
    "R23 S06 sends «$label» as its own flag",
    async ({ expected, label }) => {
      const { onClose } = renderCreate(CREATE_CONTEXTS.book);

      await chooseFriendship();
      await userEvent.click(detailsTrigger());
      await userEvent.click(spoilersTrigger());
      await userEvent.click(spoilerSwitch(label));
      await submitAndWaitForClose(onClose);

      expect(createBodies()).toEqual([
        expect.objectContaining({ initialBookStates: [expect.objectContaining(expected)] }),
      ]);
    },
  );
});
