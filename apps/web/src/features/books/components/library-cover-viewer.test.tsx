import type { MediaCrop, MediaView } from "@app/shared";

import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";
import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, waitFor } from "@/test-utils";

import { makeBookDetailsView, makeBookView, makeEditGuard } from "./book-details.fixtures";
import { LibraryCoverViewer } from "./library-cover-viewer";

vi.mock("@/features/media/components/image-crop-dialog", () => ({
  ImageCropDialog: ({
    file,
    onCropped,
  }: {
    file: File;
    onCropped: (result: { crop: MediaCrop; file: File }) => void;
  }) => (
    <button
      onClick={() => onCropped({ crop: { height: 1600, width: 1200, x: 0, y: 0 }, file })}
      type="button"
    >
      complete crop
    </button>
  ),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const cover = messages.books.cover;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let savedCoverId: string;
let updateReply: { body: unknown; status: number };

function coverBodies(): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([, init]) => JSON.parse(String(init?.body)));
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function makeMedia(id: string): MediaView {
  return {
    contentType: "image/png",
    createdAt: "2026-01-01T00:00:00.000Z",
    height: 1600,
    id,
    kind: "book_cover",
    name: null,
    sizeBytes: 1024,
    urls: { card: "/card.webp", full: "/full.webp", thumb: "/thumb.webp" },
    width: 1200,
  };
}

async function replaceCover({
  onClose,
  onWriteSettled = () => undefined,
}: {
  onClose: () => void;
  onWriteSettled?: (settledWrites: number) => void;
}) {
  const { queryClient } = renderWithProviders(
    <LibraryCoverViewer
      bookId={BOOK_ID}
      media={makeMedia("media-old")}
      onClose={onClose}
      title="Останнє бажання"
    />,
  );
  let settledWrites = 0;
  queryClient.getMutationCache().subscribe((event) => {
    if (event.type !== "updated") return;
    if (event.action.type !== "success" && event.action.type !== "error") return;
    settledWrites += 1;
    onWriteSettled(settledWrites);
  });
  fireEvent.change(screen.getByLabelText(cover.replace, { selector: "input" }), {
    target: { files: [new File(["cover"], "cover.png", { type: "image/png" })] },
  });
  fireEvent.click(await screen.findByText("complete crop"));
}

function signIn(userId: null | string) {
  registerAuthBridge({
    getAccessToken: () => null,
    getGeneration: () => 0,
    getUserId: () => userId,
    refresh: () => Promise.reject(new Error("no refresh")),
  });
}

beforeEach(() => {
  savedCoverId = "media-old";
  updateReply = { body: makeBookView({ id: BOOK_ID }), status: 200 };
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = String(input);
    if (url.includes("/api/media")) return json(makeMedia("media-new"));
    if (init?.method === "PATCH") return json(updateReply.body, updateReply.status);
    return json(
      makeBookDetailsView({
        cover: makeMedia(savedCoverId),
        editGuard: makeEditGuard({ cover: "cover-fresh" }),
        id: BOOK_ID,
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  signIn(null);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("LibraryCoverViewer", () => {
  it("sends the new cover with the guard read from fresh details", async () => {
    const onClose = vi.fn();
    await replaceCover({ onClose });

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(coverBodies()).toEqual([
      { coverMediaId: "media-new", expectedEdit: { cover: "cover-fresh" } },
    ]);
    expect(toast.success).toHaveBeenCalledWith(cover.replaceSuccess);
  });

  it.each([
    { endsAfterWrites: 1, sentCovers: 0, status: 200, write: "the upload is confirmed" },
    { endsAfterWrites: 2, sentCovers: 1, status: 200, write: "the cover is saved" },
    { endsAfterWrites: 2, sentCovers: 1, status: 409, write: "the cover is refused" },
    { endsAfterWrites: 2, sentCovers: 1, status: 500, write: "the save gets no clear answer" },
  ])(
    "stops silently when another account signs in as $write",
    async ({ endsAfterWrites, sentCovers, status }) => {
      signIn(BOOK_ID);
      updateReply = { ...updateReply, status };
      const onClose = vi.fn();
      await replaceCover({
        onClose,
        onWriteSettled: (settledWrites) => {
          if (settledWrites === endsAfterWrites) signIn("another-account");
        },
      });

      await waitFor(() => expect(screen.queryByText("complete crop")).not.toBeInTheDocument());
      expect(
        fetchMock.mock.calls.filter(([input]) => String(input).includes("/api/media")),
      ).toHaveLength(1);
      expect(coverBodies()).toHaveLength(sentCovers);
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
      expect(toast.warning).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    },
  );

  it("does not replace a cover that is no longer the shown one", async () => {
    savedCoverId = "media-from-another-tab";
    await replaceCover({ onClose: vi.fn() });

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(messages.books.editConflict.title),
    );
    expect(coverBodies()).toEqual([]);
  });

  it("says the data changed on a conflict and does not send the cover again", async () => {
    updateReply = {
      body: {
        code: "book_edit_conflict",
        details: { conflictKeys: ["cover"] },
        message: "The book was changed after it was opened for editing",
      },
      status: 409,
    };
    const onClose = vi.fn();
    await replaceCover({ onClose });

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(messages.books.editConflict.title),
    );
    expect(coverBodies()).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not call the cover refused when the answer to the save never came", async () => {
    updateReply = { body: { message: "Internal server error" }, status: 500 };
    const onClose = vi.fn();
    await replaceCover({ onClose });

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(messages.common.outcome.unknownTitle, {
        description: messages.common.outcome.unresolved,
      }),
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(coverBodies()).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});
