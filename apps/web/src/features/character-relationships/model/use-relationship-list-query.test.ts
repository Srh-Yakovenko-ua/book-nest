import type { UrlUpdateEvent } from "nuqs/adapters/testing";

import { renderHook } from "@testing-library/react";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { describe, expect, it } from "vitest";

import { waitFor } from "@/test-utils";

import { RELATIONSHIP_FIXTURE } from "./relationships.fixtures";
import { useRelationshipListQuery } from "./use-relationship-list-query";

const FULL_LIST_SEARCH = [
  "tab=relationships",
  "relQ=Цірі",
  "relCat=family",
  "relType=ally_of",
  "relStatus=ended",
  "relCanon=true",
  `relBook=${RELATIONSHIP_FIXTURE.book.id}`,
  "relSort=name_desc",
].join("&");

describe("useRelationshipListQuery clearCriteria", () => {
  it("drops the search and every filter and keeps the sort and the other page params", async () => {
    const events: UrlUpdateEvent[] = [];
    const { result } = renderHook(
      () =>
        useRelationshipListQuery({
          characterId: RELATIONSHIP_FIXTURE.geralt.id,
          contextBookId: null,
          kind: "character",
        }),
      {
        wrapper: withNuqsTestingAdapter({
          hasMemory: true,
          onUrlUpdate: (event) => events.push(event),
          searchParams: FULL_LIST_SEARCH,
        }),
      },
    );

    act(() => {
      result.current.clearCriteria();
    });

    await waitFor(() =>
      expect(Object.fromEntries(events.at(-1)?.searchParams ?? [])).toEqual({
        relSort: "name_desc",
        tab: "relationships",
      }),
    );
  });
});
