import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { screen, userEvent, waitFor, within } from "@/test-utils";

import {
  chooseGuardianship,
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
  openSection,
  pickParticipant,
  positionsTrigger,
  queueCreateReplies,
  renderCreate,
  rolePreview,
  roleSummary,
  spoilersTrigger,
  stateTrigger,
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

const GUARDIANSHIP_SUMMARY = roleSummary({ source: GERALT, target: CIRI, type: "guardian_of" });

const ENDING_INPUT = { chapter: "12", invalidAudio: "abc" } as const;

const DESCRIPTION_COUNTER = { empty: "0/5000", fiveLetters: "5/5000" } as const;

const NEW_DRAFT_SUMMARIES = {
  positions: editor.positions.summaryEmpty,
  spoilers: editor.spoilers.summaryNone,
  state: `${copy.statuses.active} · ${editor.state.summaryNoDescription}`,
} as const;

const SPOILER_SUMMARIES = [
  { expected: editor.spoilers.summaryNone, switches: [] },
  { expected: editor.spoilers.summaryType, switches: [editor.spoilers.hideType] },
  { expected: editor.spoilers.summaryDescription, switches: [editor.spoilers.hideDescription] },
  {
    expected: editor.spoilers.summaryTypeAndDescription,
    switches: [editor.spoilers.hideType, editor.spoilers.hideDescription],
  },
  {
    expected: editor.spoilers.summaryWholeRelationship,
    switches: [
      editor.spoilers.hideType,
      editor.spoilers.hideDescription,
      editor.spoilers.relationship,
    ],
  },
] as const;

const SPOILER_TOGGLES = [
  {
    expected: {
      hideRelationshipAsSpoiler: false,
      isDescriptionSpoiler: false,
      isTypeSpoiler: true,
    },
    label: editor.spoilers.hideType,
  },
  {
    expected: {
      hideRelationshipAsSpoiler: false,
      isDescriptionSpoiler: true,
      isTypeSpoiler: false,
    },
    label: editor.spoilers.hideDescription,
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
  const group = screen.getByRole("group", { name: editor.positions.introducedHeading });
  return within(group).getByRole(role, { name });
}

async function chooseFriendship() {
  await pickParticipant({ name: GERALT.name, slot: editor.participants.source });
  await pickParticipant({ name: CIRI.name, slot: editor.participants.target });
  await userEvent.click(screen.getByRole("combobox", { name: editor.type.label }));
  await userEvent.type(screen.getByPlaceholderText(editor.type.search), copy.types.friend_of);
  await userEvent.click(await screen.findByRole("option", { name: copy.types.friend_of }));
}

function endingField(role: "spinbutton" | "textbox", name: string): HTMLElement {
  const group = screen.getByRole("group", { name: editor.positions.endedHeading });
  return within(group).getByRole(role, { name });
}

function spoilerSwitch(name: string): HTMLElement {
  return screen.getByRole("switch", { name });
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

describe("relationship create per-book cards opening", () => {
  it("D8 heads the per-book cards with a static «Додатково для цієї книги» and keeps «Необов’язково» out of its name", () => {
    renderCreate(CREATE_CONTEXTS.book);

    expect(
      screen.getByRole("heading", { level: 3, name: editor.details.section }),
    ).toBeInTheDocument();
    expect(screen.getByText(editor.details.optional)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: new RegExp(`^${editor.details.section}`) }),
    ).not.toBeInTheDocument();
  });

  it("D7 keeps the state, positions and spoilers cards closed on a new draft and sums each up in its header", () => {
    renderCreate(CREATE_CONTEXTS.book);

    expect(stateTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(stateTrigger()).toHaveTextContent(endingWith(NEW_DRAFT_SUMMARIES.state));
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(positionsTrigger()).toHaveTextContent(endingWith(NEW_DRAFT_SUMMARIES.positions));
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(spoilersTrigger()).toHaveTextContent(endingWith(NEW_DRAFT_SUMMARIES.spoilers));
    expect(screen.queryByRole("radiogroup", { name: editor.state.status })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: editor.positions.introducedHeading }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("S01 R15 opens on an active status and an empty description", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("state");

    expect(statusChip(copy.statuses.active)).toBeChecked();
    expect(descriptionField()).toHaveValue("");
  });

  it("R28 keeps the description after «Стан і опис» is collapsed and opened again", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("state");
    await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
    await userEvent.click(stateTrigger());
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(stateTrigger());

    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
  });

  it("R28 S09 keeps «Стан і опис» open with its description while «Спойлери» opens", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("state");
    await userEvent.type(descriptionField(), CREATE_DESCRIPTION);
    await userEvent.click(spoilersTrigger());

    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(descriptionField()).toHaveValue(CREATE_DESCRIPTION);
    expect(writeRequests()).toEqual([]);
  });
});

describe("relationship create state card status", () => {
  it.each(Object.values(copy.statuses))(
    "labels the status for this book as «%s» once it is chosen",
    async (status) => {
      renderCreate(CREATE_CONTEXTS.book);

      await openSection("state");
      await userEvent.click(statusChip(status));

      expect(statusChip(status)).toBeChecked();
    },
  );

  it("explains the secret status as a plot fact only while «Таємний» is chosen", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("state");
    await userEvent.click(statusChip(copy.statuses.hidden));
    expect(screen.getByText(SECRET_STATUS_HINT)).toHaveRole("status");
    await userEvent.click(statusChip(copy.statuses.active));

    expect(screen.queryByText(SECRET_STATUS_HINT)).not.toBeInTheDocument();
  });

  it("R21 S07 saves the secret status with every spoiler flag left off", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await openSection("state");
    await userEvent.click(statusChip(copy.statuses.hidden));
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [{ ...CREATE_DEFAULT_BOOK_STATE, bookId: BOOK.id, status: "hidden" }],
      }),
    ]);
  });
});

describe("relationship create state card description", () => {
  it("S03 counts the description against its 5000 character limit", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("state");
    expect(descriptionField()).toHaveAccessibleDescription(DESCRIPTION_COUNTER.empty);
    await userEvent.type(descriptionField(), "Друзі");

    expect(descriptionField()).toHaveAccessibleDescription(DESCRIPTION_COUNTER.fiveLetters);
  });

  it("S03 sends the description trimmed", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await openSection("state");
    await userEvent.type(descriptionField(), `  ${CREATE_DESCRIPTION}  `);
    await submitAndWaitForClose(onClose);

    expect(createBodies()).toEqual([
      expect.objectContaining({
        initialBookStates: [expect.objectContaining({ description: CREATE_DESCRIPTION })],
      }),
    ]);
  });
});

describe("relationship create positions card", () => {
  it("names the beginning «Поява зв’язку» and describes it as a place in the book", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");

    expect(
      screen.getByRole("group", { name: editor.positions.introducedHeading }),
    ).toHaveAccessibleDescription(editor.positions.introducedPrompt);
  });

  it("shows the beginning first and keeps the ending behind «Додати позицію завершення»", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");

    expect(
      screen.getByRole("group", { name: editor.positions.introducedHeading }),
    ).toBeInTheDocument();
    expect(addEndingButton()).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: editor.positions.endedHeading }),
    ).not.toBeInTheDocument();
  });

  it("adds «Завершення зв’язку», described as a place in the book, once «Додати позицію завершення» is pressed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");
    await userEvent.click(addEndingButton());

    expect(
      screen.getByRole("group", { name: editor.positions.endedHeading }),
    ).toHaveAccessibleDescription(editor.positions.endedPrompt);
    expect(
      screen.queryByRole("button", { name: editor.positions.addEnded }),
    ).not.toBeInTheDocument();
  });

  it("moves the focus to the ending chapter once «Додати позицію завершення» is pressed", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");
    await userEvent.click(addEndingButton());

    await waitFor(() => expect(endingField("textbox", editor.positions.chapter)).toHaveFocus());
  });

  it("S04 shows the ending at once when the status turns ended", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("state");
    await userEvent.click(statusChip(copy.statuses.ended));

    expect(screen.getByRole("group", { name: editor.positions.endedHeading })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: editor.positions.addEnded }),
    ).not.toBeInTheDocument();
  });

  it("R28 keeps a filled ending in view after the positions are collapsed and opened again", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");
    await userEvent.click(addEndingButton());
    await userEvent.type(endingField("textbox", editor.positions.chapter), ENDING_INPUT.chapter);
    await userEvent.click(positionsTrigger());
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(positionsTrigger());

    expect(endingField("textbox", editor.positions.chapter)).toHaveValue(ENDING_INPUT.chapter);
  });

  it("R20 keeps a filled ending in view after the status goes back to active", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("state");
    await userEvent.click(statusChip(copy.statuses.ended));
    await userEvent.type(endingField("textbox", editor.positions.chapter), ENDING_INPUT.chapter);
    await userEvent.click(statusChip(copy.statuses.active));

    expect(endingField("textbox", editor.positions.chapter)).toHaveValue(ENDING_INPUT.chapter);
  });

  it("S05 shows no position warning while the beginning has no chapter or audio marker", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");

    expect(screen.queryByText(editor.positions.markerWarning)).not.toBeInTheDocument();
    expect(beginningField("spinbutton", editor.positions.page)).not.toHaveAccessibleDescription();
  });

  it("S05 W63 W64 warns on the page field when the beginning has a chapter but no page", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");
    await userEvent.type(beginningField("textbox", editor.positions.chapter), ENDING_INPUT.chapter);

    expect(beginningField("spinbutton", editor.positions.page)).toHaveAccessibleDescription(
      `${editor.positions.markerWarning} ${editor.positions.markerConsequence}`,
    );
  });

  it("S05 W63 places the marker warning inside «Поява зв’язку» under its fields and above «Додати позицію завершення»", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");
    await userEvent.type(beginningField("textbox", editor.positions.chapter), ENDING_INPUT.chapter);

    const beginning = screen.getByRole("group", { name: editor.positions.introducedHeading });
    const warning = within(beginning).getByText(editor.positions.markerWarning);
    expect(beginningField("textbox", editor.positions.audio).compareDocumentPosition(warning)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(warning.compareDocumentPosition(addEndingButton())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("S05 W63 drops the warning once the beginning also has a page", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("positions");
    await userEvent.type(beginningField("textbox", editor.positions.chapter), ENDING_INPUT.chapter);
    await userEvent.type(beginningField("spinbutton", editor.positions.page), "40");

    expect(screen.queryByText(editor.positions.markerWarning)).not.toBeInTheDocument();
  });

  it("S05 R19 describes the beginning chapter the server rejected by the error", async () => {
    queueCreateReplies(
      jsonResponse(
        {
          errorsMessages: [
            { field: "initialBookStates.0.introducedChapter", message: "Chapter is invalid" },
          ],
        },
        400,
      ),
    );
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await userEvent.click(createButton());

    await waitFor(() => expect(beginningField("textbox", editor.positions.chapter)).toHaveFocus());
    expect(beginningField("textbox", editor.positions.chapter)).toHaveAccessibleDescription(
      editor.errors.invalidValue,
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("S04 S05 R20 opens the positions when the status turns ended and still saves without an ending", async () => {
    const { onClose } = renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await openSection("state");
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

    await openSection("state");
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
    await openSection("state");
    await userEvent.click(statusChip(copy.statuses.ended));
    await userEvent.type(endingField("textbox", editor.positions.chapter), "12");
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
    await openSection("positions");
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

  it("R19 P0-2 reopens only the collapsed positions and focuses an invalid audio time instead of saving", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await openSection("positions");
    await userEvent.type(beginningField("textbox", editor.positions.audio), "abc");
    await userEvent.click(positionsTrigger());
    await userEvent.click(createButton());

    await waitFor(() => expect(beginningField("textbox", editor.positions.audio)).toHaveFocus());
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(stateTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(beginningField("textbox", editor.positions.audio)).toHaveAccessibleDescription(
      editor.errors.audioInvalid,
    );
    expect(createBodies()).toEqual([]);
  });

  it("R19 P0-2 reopens the collapsed positions, keeps the opened spoilers and focuses the page the server rejected", async () => {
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
    await openSection("positions");
    await userEvent.type(beginningField("spinbutton", editor.positions.page), "120");
    await userEvent.click(positionsTrigger());
    await openSection("spoilers");
    await userEvent.click(createButton());

    await waitFor(() => expect(beginningField("spinbutton", editor.positions.page)).toHaveFocus());
    expect(positionsTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(beginningField("spinbutton", editor.positions.page)).toHaveAccessibleDescription(
      editor.errors.invalidValue,
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("R19 reopens the collapsed positions with the ending and focuses its invalid audio time", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseFriendship();
    await openSection("positions");
    await userEvent.click(addEndingButton());
    await userEvent.type(endingField("textbox", editor.positions.audio), ENDING_INPUT.invalidAudio);
    await userEvent.click(positionsTrigger());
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

describe("relationship create spoilers card", () => {
  it.each(SPOILER_SUMMARIES)(
    "S06 names the open header after the card alone and sums up the spoilers as «$expected» once it is closed",
    async ({ expected, switches }) => {
      renderCreate(CREATE_CONTEXTS.book);

      await openSection("spoilers");
      for (const name of switches) await userEvent.click(spoilerSwitch(name));
      expect(spoilersTrigger()).toHaveAccessibleName(editor.spoilers.section);
      await userEvent.click(spoilersTrigger());

      expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "false");
      expect(spoilersTrigger()).toHaveTextContent(endingWith(expected));
    },
  );

  it("S07 R22 R23 explains every spoiler switch with the approved text", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("spoilers");

    expect(spoilerSwitch(editor.spoilers.hideType)).toHaveAccessibleDescription(
      editor.spoilers.hideTypeHint,
    );
    expect(spoilerSwitch(editor.spoilers.hideDescription)).toHaveAccessibleDescription(
      editor.spoilers.hideDescriptionHint,
    );
    expect(spoilerSwitch(editor.spoilers.relationship)).toHaveAccessibleDescription(
      editor.spoilers.hideRelationshipHint,
    );
  });

  it("notes that full hiding takes priority while disabling the partial switches and keeping their values", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await openSection("spoilers");
    await userEvent.click(spoilerSwitch(editor.spoilers.hideType));
    expect(screen.queryByText(editor.spoilers.wholeRelationshipPriority)).not.toBeInTheDocument();
    await userEvent.click(spoilerSwitch(editor.spoilers.relationship));

    expect(screen.getByText(editor.spoilers.wholeRelationshipPriority)).toHaveRole("status");
    expect(spoilerSwitch(editor.spoilers.hideType)).toBeChecked();
    expect(spoilerSwitch(editor.spoilers.hideType)).toBeDisabled();
    expect(spoilerSwitch(editor.spoilers.hideDescription)).not.toBeChecked();
    expect(spoilerSwitch(editor.spoilers.hideDescription)).toBeDisabled();
  });

  it("S02 P1-4 keeps the type in the author summary while the spoilers hide it from readers", async () => {
    renderCreate(CREATE_CONTEXTS.book);

    await chooseGuardianship();
    await openSection("spoilers");
    await userEvent.click(spoilerSwitch(editor.spoilers.hideType));
    await userEvent.click(spoilerSwitch(editor.spoilers.relationship));

    expect(rolePreview(GUARDIANSHIP_SUMMARY)).toBeInTheDocument();
  });

  it("R23 opens the closed spoilers card on a spoiler switch the server rejected and describes it with its hint and the error", async () => {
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
      expect(spoilerSwitch(editor.spoilers.hideType)).toHaveAttribute("aria-invalid", "true"),
    );
    expect(spoilersTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(spoilerSwitch(editor.spoilers.hideType)).toHaveAccessibleDescription(
      `${editor.spoilers.hideTypeHint} ${editor.errors.invalidValue}`,
    );
    expect(screen.getByText(editor.errors.invalidValue)).toHaveRole("alert");
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(SPOILER_TOGGLES)(
    "R23 S06 sends «$label» as its own flag",
    async ({ expected, label }) => {
      const { onClose } = renderCreate(CREATE_CONTEXTS.book);

      await chooseFriendship();
      await openSection("spoilers");
      await userEvent.click(spoilerSwitch(label));
      await submitAndWaitForClose(onClose);

      expect(createBodies()).toEqual([
        expect.objectContaining({ initialBookStates: [expect.objectContaining(expected)] }),
      ]);
    },
  );
});
