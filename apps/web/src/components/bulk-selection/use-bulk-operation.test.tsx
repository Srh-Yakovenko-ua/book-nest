import type { ReactNode } from "react";

import { act, renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { SelectionStore } from "@/lib/create-selection-store";

import { createSelectionStore } from "@/lib/create-selection-store";
import { ApiError } from "@/lib/http-client";
import messages from "@/messages/uk.json";

import type { BulkItemResult } from "./operation-model";
import type { BulkOperationRequest } from "./use-bulk-operation";

import { useBulkOperation } from "./use-bulk-operation";

function changed(id: string): BulkItemResult {
  return { id, outcome: "changed", proof: "response" };
}

function clickOf(action: unknown): () => void {
  const { onClick } = z.object({ onClick: z.function() }).parse(action);
  return () => void onClick();
}

function requestOf(overrides: Partial<BulkOperationRequest>): BulkOperationRequest {
  return {
    ids: ["a", "b", "c"],
    readBack: async () => [],
    success: (count) => `saved ${count}`,
    title: "Save",
    write: async (ids) => ({ items: ids.map(changed) }),
    ...overrides,
  };
}

function setup() {
  const store = createSelectionStore({ cap: 100 });
  store.publishLoaded({
    isTransitioning: false,
    items: ["a", "b", "c", "d"].map((id) => ({ id })),
  });
  store.enter();
  store.toggleLoaded();
  const { result, unmount } = renderHook(() => useBulkOperation(store), { wrapper: Wrapper });
  const selected = () => [...store.getState().selected.keys()];
  return { result, selected, store, unmount };
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useBulkOperation", () => {
  it("removes only settled targets and keeps the mode", async () => {
    const { result, selected, store } = setup();

    await act(() =>
      result.current.run(
        requestOf({
          write: async () => ({
            items: [changed("a"), { id: "b", outcome: "skipped", proof: "response" }, changed("d")],
          }),
        }),
      ),
    );

    expect(selected()).toEqual(["b", "c", "d"]);
    expect(store.getState().mode).toBe(true);
    expect(result.current.state?.items.map(({ outcome }) => outcome)).toEqual([
      "changed",
      "skipped",
      "unknown",
    ]);
  });

  it("runs a second submit only after the first one has settled", async () => {
    const { result } = setup();
    const write = vi.fn(requestOf({}).write);

    await act(async () => {
      const first = result.current.run(requestOf({ write }));
      const second = result.current.run(requestOf({ write }));
      expect(await second).toBeNull();
      await first;
    });

    expect(write).toHaveBeenCalledTimes(1);
  });

  it("checks a lost response without writing again", async () => {
    const { result, selected } = setup();
    const write = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const readBack = vi
      .fn()
      .mockResolvedValueOnce([{ id: "a", outcome: "already", proof: "readback" }])
      .mockResolvedValueOnce([{ id: "b", outcome: "already", proof: "readback" }]);

    await act(() => result.current.run(requestOf({ readBack, write })));
    expect(selected()).toEqual(["b", "c", "d"]);

    await act(() => result.current.check());
    expect(readBack).toHaveBeenLastCalledWith(["b", "c"]);
    expect(selected()).toEqual(["c", "d"]);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("keeps the selection and reports a rejected write", async () => {
    const error = vi.spyOn(toast, "error");
    const { result, selected } = setup();

    const run = await act(() =>
      result.current.run(
        requestOf({
          write: async () => {
            throw new ApiError(409, "Conflict");
          },
        }),
      ),
    );

    expect(run?.isRejected).toBe(true);
    expect(selected()).toEqual(["a", "b", "c", "d"]);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("leaves a newer selection alone when the old collection is gone", async () => {
    const success = vi.spyOn(toast, "success");
    const { result, store } = setup();
    let finish: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      finish = resolve;
    });

    await act(async () => {
      const running = result.current.run(
        requestOf({
          write: async (ids) => {
            await held;
            return { items: ids.map(changed) };
          },
        }),
      );
      store.setAlive(false);
      finish();
      expect((await running)?.isStale).toBe(true);
    });

    expect(success).not.toHaveBeenCalled();
  });

  it.each([
    ["Done", (store: SelectionStore) => store.exit()],
    [
      "a new selection",
      (store: SelectionStore) => {
        store.exit();
        store.enter();
        store.toggleLoaded();
      },
    ],
    ["leaving the page", (store: SelectionStore) => store.setAlive(false)],
  ])("closes the old result and refuses its retry and check after %s", async (_label, leave) => {
    const { result, store } = setup();
    const write = vi.fn<BulkOperationRequest["write"]>(async () => ({
      items: [
        changed("a"),
        { id: "b", isRetryable: true, outcome: "failed", proof: "response" },
        { id: "c", outcome: "unknown", proof: "unconfirmed" },
      ],
    }));
    const readBack = vi.fn<BulkOperationRequest["readBack"]>(async () => []);
    await act(() => result.current.run(requestOf({ readBack, write })));
    act(() => result.current.setIsReviewOpen(true));
    const former = result.current;
    expect(former.review).not.toBeNull();
    readBack.mockClear();

    act(() => leave(store));
    const selectedAfter = [...store.getState().selected.keys()];
    await act(async () => {
      former.retry();
      await former.check();
      former.setIsReviewOpen(true);
    });

    expect(result.current.review).toBeNull();
    expect(result.current.state).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
    expect(readBack).not.toHaveBeenCalled();
    expect([...store.getState().selected.keys()]).toEqual(selectedAfter);
  });

  it("dismisses the result toast and ignores its button once the mode is left", async () => {
    const warning = vi.spyOn(toast, "warning");
    const dismiss = vi.spyOn(toast, "dismiss");
    const { result, store } = setup();

    await act(() =>
      result.current.run(
        requestOf({
          write: async () => {
            throw new TypeError("Failed to fetch");
          },
        }),
      ),
    );
    const toastId: unknown = warning.mock.results[0]?.value;
    const action: unknown = warning.mock.lastCall?.[1]?.action;
    act(() => {
      store.exit();
      store.enter();
    });
    expect(dismiss).toHaveBeenCalledWith(toastId);

    act(() => clickOf(action)());
    expect(result.current.review).toBeNull();
  });

  it("starts nothing while the selection mode is off", async () => {
    const { result, store } = setup();
    const write = vi.fn(requestOf({}).write);
    act(() => store.exit());

    expect(await act(() => result.current.run(requestOf({ write })))).toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it("keeps every outcome of an all-failed write and retries exactly the failed books", async () => {
    const error = vi.spyOn(toast, "error");
    const { result, selected } = setup();
    const write = vi
      .fn<BulkOperationRequest["write"]>()
      .mockRejectedValueOnce(new ApiError(409, "Conflict"))
      .mockImplementation(async (ids) => ({ items: ids.map(changed) }));

    const run = await act(() =>
      result.current.run(
        requestOf({
          excluded: [
            { id: "a", outcome: "already", proof: "response" },
            { id: "d", outcome: "skipped", proof: "response" },
          ],
          ids: ["a", "b", "c", "d"],
          write,
        }),
      ),
    );

    expect(run?.isRejected).toBe(true);
    expect(result.current.state?.items.map(({ outcome }) => outcome)).toEqual([
      "already",
      "failed",
      "failed",
      "skipped",
    ]);
    expect(selected()).toEqual(["b", "c", "d"]);

    act(() => clickOf(error.mock.lastCall?.[1]?.action)());
    await act(async () => result.current.retry());

    expect(write.mock.calls).toEqual([[["b", "c"]], [["b", "c"]]]);
    expect(selected()).toEqual(["d"]);
  });

  it("offers no retry for a deterministic rejection", async () => {
    const error = vi.spyOn(toast, "error");
    const { result } = setup();
    const write = vi.fn(async () => {
      throw new ApiError(422, "Unprocessable");
    });

    await act(() => result.current.run(requestOf({ write })));
    act(() => result.current.setIsReviewOpen(true));
    await act(async () => result.current.retry());

    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.lastCall?.[1]?.action).toBeUndefined();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("keeps an unconfirmed result through an independent operation", async () => {
    const { result, selected } = setup();
    const readBack = vi.fn<BulkOperationRequest["readBack"]>(async () => []);
    await act(() =>
      result.current.run(
        requestOf({
          ids: ["a", "b"],
          readBack,
          write: async () => {
            throw new TypeError("Failed to fetch");
          },
        }),
      ),
    );
    await act(() => result.current.run(requestOf({ ids: ["d"] })));
    expect(selected()).toEqual(["a", "b", "c"]);
    expect(result.current.unresolvedIds).toEqual(["a", "b"]);

    act(() => result.current.setIsReviewOpen(true));
    expect(result.current.review?.items.map(({ id }) => id)).toEqual(["a", "b"]);
    readBack.mockResolvedValueOnce([{ id: "a", outcome: "already", proof: "readback" }]);
    await act(() => result.current.check());

    expect(result.current.review?.items.map(({ outcome }) => outcome)).toEqual([
      "already",
      "unknown",
    ]);
    expect(selected()).toEqual(["b", "c"]);
  });

  it("updates the unconfirmed notice when the dialog closes before the check ends", async () => {
    const warning = vi.spyOn(toast, "warning");
    const { result } = setup();
    let answer: (items: readonly BulkItemResult[]) => void = () => undefined;
    const readBack = vi
      .fn<BulkOperationRequest["readBack"]>()
      .mockResolvedValueOnce([])
      .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));

    await act(() =>
      result.current.run(
        requestOf({
          readBack,
          write: async () => {
            throw new TypeError("Failed to fetch");
          },
        }),
      ),
    );
    act(() => result.current.setIsReviewOpen(true));
    let checking: Promise<void> = Promise.resolve();
    act(() => {
      checking = result.current.check();
    });
    act(() => result.current.setIsReviewOpen(false));
    await act(async () => {
      answer([{ id: "a", outcome: "already", proof: "readback" }]);
      await checking;
    });

    expect(warning.mock.lastCall?.[1]?.description).toBe("Уже виконано: 1 · Не підтверджено: 2");
  });

  it("keeps unconfirmed targets selected when the operation unmounts first", async () => {
    const { result, selected, unmount } = setup();

    await act(() =>
      result.current.run(
        requestOf({
          write: async () => {
            throw new TypeError("Failed to fetch");
          },
        }),
      ),
    );
    unmount();

    expect(selected()).toEqual(["a", "b", "c", "d"]);
  });

  it("settles a saved write whose operation unmounted while its selection stayed", async () => {
    const { result, selected, store, unmount } = setup();
    let finish: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let running: ReturnType<typeof result.current.run> = Promise.resolve(null);
    act(() => {
      running = result.current.run(
        requestOf({
          write: async (ids) => {
            await held;
            return { items: ids.map(changed) };
          },
        }),
      );
    });
    unmount();
    finish();
    await running;

    expect(selected()).toEqual(["d"]);
    expect(store.getState().isLocked).toBe(false);
  });

  it("stays neutral when everything already had the requested state", async () => {
    const info = vi.spyOn(toast, "info");
    const success = vi.spyOn(toast, "success");
    const { result } = setup();

    await act(() =>
      result.current.run(
        requestOf({
          write: async (ids) => ({
            items: ids.map((id) => ({ id, outcome: "already", proof: "response" })),
          }),
        }),
      ),
    );

    expect(info).toHaveBeenCalledTimes(1);
    expect(success).not.toHaveBeenCalled();
  });
});
