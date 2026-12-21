import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { canonicalIdSet, matchesAnyKeyPrefix, matchesApiRoot, retireQueries } from "./query-keys";
import { RetiredEntityError } from "./retired-entity-error";

const matchesBooks = matchesApiRoot("/api/books");

const RETIRED_KEYS = {
  observed: ["/api/books", "detail", "observed-book"],
  unobserved: ["/api/books", "detail", "unobserved-book"],
} as const;

describe("canonicalIdSet", () => {
  it("returns a sorted copy without repeats and keeps the source as it was", () => {
    const ids = ["b", "a", "b"];

    expect(canonicalIdSet(ids)).toEqual(["a", "b"]);
    expect(ids).toEqual(["b", "a", "b"]);
  });
});

describe("matchesApiRoot", () => {
  it("matches a key whose head is the root itself", () => {
    expect(matchesBooks({ queryKey: ["/api/books"] })).toBe(true);
  });

  it("matches a generated key whose head is a sub-path of the root", () => {
    expect(matchesBooks({ queryKey: ["/api/books/facets", {}] })).toBe(true);
  });

  it("does not match a sibling resource that only shares the root as a text prefix", () => {
    expect(matchesBooks({ queryKey: ["/api/books-to-buy"] })).toBe(false);
  });

  it("does not match a key whose head is not a string", () => {
    expect(matchesBooks({ queryKey: [["/api/books"]] })).toBe(false);
  });

  it("does not match an empty key", () => {
    expect(matchesBooks({ queryKey: [] })).toBe(false);
  });
});

describe("retireQueries", () => {
  it("turns an observed match into an unavailable one without refetching it", () => {
    const client = new QueryClient();
    const queryFn = vi.fn(() => Promise.resolve("refetched"));
    client.setQueryData(RETIRED_KEYS.observed, "cached");
    const observer = new QueryObserver(client, {
      queryFn,
      queryKey: RETIRED_KEYS.observed,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);

    retireQueries(client, matchesAnyKeyPrefix(RETIRED_KEYS.observed));

    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(observer.getCurrentResult().error).toBeInstanceOf(RetiredEntityError);
    expect(client.getQueryState(RETIRED_KEYS.observed)?.isInvalidated).toBe(true);
    expect(queryFn).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("ignores a read of an observed match that answers after the retirement", async () => {
    const client = new QueryClient();
    let answer: (value: string) => void = () => undefined;
    const queryFn = vi.fn(() => new Promise<string>((resolve) => (answer = resolve)));
    client.setQueryData(RETIRED_KEYS.observed, "cached");
    const observer = new QueryObserver(client, {
      queryFn,
      queryKey: RETIRED_KEYS.observed,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    void client.invalidateQueries({ queryKey: RETIRED_KEYS.observed });
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1));

    retireQueries(client, matchesAnyKeyPrefix(RETIRED_KEYS.observed));
    answer("late");
    await Promise.resolve();

    expect(client.getQueryState(RETIRED_KEYS.observed)).toMatchObject({
      data: undefined,
      fetchStatus: "idle",
      status: "error",
    });
    unsubscribe();
  });

  it("loads a retired match again once it is invalidated by an undo", async () => {
    const client = new QueryClient();
    const queryFn = vi.fn(() => Promise.resolve("restored"));
    client.setQueryData(RETIRED_KEYS.observed, "cached");
    const observer = new QueryObserver(client, {
      queryFn,
      queryKey: RETIRED_KEYS.observed,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    retireQueries(client, matchesAnyKeyPrefix(RETIRED_KEYS.observed));

    await client.invalidateQueries({ queryKey: RETIRED_KEYS.observed });

    expect(observer.getCurrentResult()).toMatchObject({ data: "restored", error: null });
    expect(queryFn).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("removes a match that nothing observes", () => {
    const client = new QueryClient();
    client.setQueryData(RETIRED_KEYS.unobserved, "cached");

    retireQueries(client, matchesAnyKeyPrefix(RETIRED_KEYS.unobserved));

    expect(client.getQueryState(RETIRED_KEYS.unobserved)).toBeUndefined();
  });
});
