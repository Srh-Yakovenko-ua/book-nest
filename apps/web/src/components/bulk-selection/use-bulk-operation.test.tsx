import type { ReactNode } from "react";

import { act, renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSelectionStore } from "@/lib/create-selection-store";
import { ApiError } from "@/lib/http-client";
import messages from "@/messages/uk.json";

import type { BulkItemResult } from "./operation-model";
import type { BulkOperationRequest } from "./use-bulk-operation";

import { useBulkOperation } from "./use-bulk-operation";

function changed(id: string): BulkItemResult {
  return { id, outcome: "changed", proof: "response" };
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

  it("reports a retry that starts after the selection mode was left", async () => {
    const success = vi.spyOn(toast, "success");
    const error = vi.spyOn(toast, "error");
    const { result, store } = setup();
    const write = vi
      .fn<BulkOperationRequest["write"]>()
      .mockResolvedValueOnce({
        items: [
          changed("a"),
          { id: "b", isRetryable: true, outcome: "failed", proof: "response" },
          { id: "c", isRetryable: true, outcome: "failed", proof: "response" },
        ],
      })
      .mockRejectedValueOnce(new ApiError(409, "Conflict"))
      .mockImplementation(async (ids) => ({ items: ids.map(changed) }));

    await act(() => result.current.run(requestOf({ write })));
    act(() => store.exit());
    const rejected = await act(() => result.current.run(requestOf({ ids: ["b", "c"], write })));
    expect(rejected).toMatchObject({ isRejected: true, isStale: false });
    expect(error).toHaveBeenCalledTimes(1);

    const saved = await act(() => result.current.run(requestOf({ ids: ["b", "c"], write })));
    expect(saved?.isStale).toBe(false);
    expect(success).toHaveBeenCalledExactlyOnceWith("saved 2");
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

  it("drops unconfirmed targets from a selection that outlives the operation", async () => {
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
    expect(selected()).toEqual(["a", "b", "c", "d"]);
    unmount();

    expect(selected()).toEqual(["d"]);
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
