"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { GitFork, Network } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCharacterFamilyTreePath,
  getCharacterGraphWorkspacePath,
} from "@/features/character-relationships";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type {
  CharacterExploreAction,
  CharacterExploreTarget,
} from "../model/character-explore-target";
import type { CharacterRailScope } from "../model/character-rail-scope";
import type { CharacterExploreRegionProps } from "./character-explore-region";

import { scopedExploreStateOf } from "../model/character-explore-state";
import {
  CHARACTER_EXPLORE_ACTIONS,
  resolveCharacterExploreTarget,
} from "../model/character-explore-target";
import { CharacterExploreBookDialog } from "./character-explore-book-dialog";
import { CharacterExploreRegion } from "./character-explore-region";
import { CharacterRailCard } from "./character-rail-card";
import { CharacterRailScopeLine } from "./character-rail-scope-line";

const CHARACTER_EXPLORE = {
  actions: {
    person: {
      hint: "personHint",
      icon: Network,
      pathOf: getCharacterGraphWorkspacePath,
      pickerTitle: "picker.title.person",
    },
    tree: {
      hint: "treeHint",
      icon: GitFork,
      pathOf: getCharacterFamilyTreePath,
      pickerTitle: "picker.title.tree",
    },
  },
  itemClassName:
    "group/explore flex min-h-11 items-center gap-3 rounded-lg p-2 transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
} as const;

type CharacterExploreCardProps = {
  appearances: readonly BookCharacterView[];
  characterId: string;
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
  scope: CharacterRailScope;
  summary: CharacterExploreSummaryQuery;
};

type ExploreActionsProps = Pick<ExploreItemProps, "characterId"> & {
  items: readonly Pick<ExploreItemProps, "action" | "target">[];
};

type ExploreItemProps = {
  action: CharacterExploreAction;
  characterId: string;
  onChoose: (picker: ExplorePicker) => void;
  target: ShownExploreTarget;
};

type ExplorePicker = {
  action: CharacterExploreAction;
  appearances: readonly BookCharacterView[];
  open: boolean;
  opener: HTMLButtonElement;
};

type ExploreRailCardProps = CharacterExploreRegionProps & { scope: CharacterRailScope };

type ShownExploreTarget = Exclude<CharacterExploreTarget, { kind: "hidden" }>;

export function CharacterExploreCard({
  appearances,
  characterId,
  fallbackFocusRef,
  scope,
  summary,
}: CharacterExploreCardProps) {
  const state = scopedExploreStateOf({ query: summary, scope });

  if (appearances.length === 0) return null;

  switch (state.kind) {
    case "error":
      return (
        <ExploreRailCard
          fallbackFocusRef={fallbackFocusRef}
          onRetry={state.onRetry}
          scope={scope}
        />
      );
    case "pending":
      return (
        <ExploreRailCard fallbackFocusRef={fallbackFocusRef} scope={scope}>
          <ExploreSkeleton />
        </ExploreRailCard>
      );
    case "ready": {
      const items = CHARACTER_EXPLORE_ACTIONS.flatMap((action) => {
        const target = resolveCharacterExploreTarget({
          action,
          appearances,
          books: state.value,
          scope,
        });
        return target.kind === "hidden" ? [] : [{ action, target }];
      });

      if (items.length === 0) return null;

      return (
        <ExploreRailCard fallbackFocusRef={fallbackFocusRef} scope={scope}>
          <ExploreActions characterId={characterId} items={items} />
        </ExploreRailCard>
      );
    }
    default:
      return assertNever(state);
  }
}

function ExploreActions({ characterId, items }: ExploreActionsProps) {
  const t = useTranslations("characters.page.hub.explore");
  const [picker, setPicker] = useState<Nullable<ExplorePicker>>(null);

  return (
    <>
      <div className="flex flex-col gap-2">
        {items.some(({ target }) => target.kind === "choose") ? (
          <p className="text-sm text-muted-foreground">{t("chooseBook")}</p>
        ) : null}
        <ul className="-mx-2 flex flex-col gap-1">
          {items.map(({ action, target }) => (
            <li key={action}>
              <ExploreItem
                action={action}
                characterId={characterId}
                onChoose={setPicker}
                target={target}
              />
            </li>
          ))}
        </ul>
      </div>
      {picker === null ? null : (
        <CharacterExploreBookDialog
          appearances={picker.appearances}
          hrefOf={(bookId) =>
            CHARACTER_EXPLORE.actions[picker.action].pathOf({ bookId, characterId })
          }
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            picker.opener.focus();
          }}
          onOpenChange={(open) => setPicker({ ...picker, open })}
          open={picker.open}
          title={t(CHARACTER_EXPLORE.actions[picker.action].pickerTitle)}
        />
      )}
    </>
  );
}

function ExploreItem({ action, characterId, onChoose, target }: ExploreItemProps) {
  switch (target.kind) {
    case "choose":
      return (
        <button
          aria-haspopup="dialog"
          className={cn(CHARACTER_EXPLORE.itemClassName, "w-full cursor-pointer text-left")}
          onClick={(event) =>
            onChoose({
              action,
              appearances: target.appearances,
              open: true,
              opener: event.currentTarget,
            })
          }
          type="button"
        >
          <ExploreItemBody action={action} />
        </button>
      );
    case "direct":
      return (
        <Link
          className={CHARACTER_EXPLORE.itemClassName}
          href={CHARACTER_EXPLORE.actions[action].pathOf({ bookId: target.bookId, characterId })}
        >
          <ExploreItemBody action={action} />
        </Link>
      );
    default:
      return assertNever(target);
  }
}

function ExploreItemBody({ action }: { action: CharacterExploreAction }) {
  const t = useTranslations("characters.page.hub.explore");
  const tViews = useTranslations("relationships.workspace.views");
  const { hint, icon: Icon } = CHARACTER_EXPLORE.actions[action];

  return (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-brand transition-colors group-hover/explore:bg-card">
        <Icon aria-hidden className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm leading-snug font-medium break-words text-foreground">
          {tViews(action)}
        </span>
        <span className="text-xs leading-snug break-words text-muted-foreground transition-colors group-hover/explore:text-foreground">
          {t(hint)}
        </span>
      </span>
      <UiIcon
        className="shrink-0 text-muted-foreground transition group-hover/explore:translate-x-0.5 group-hover/explore:text-foreground motion-reduce:transition-none"
        name="chevron-right"
        size={16}
      />
    </>
  );
}

function ExploreRailCard({ scope, ...regionProps }: ExploreRailCardProps) {
  const t = useTranslations("characters.page.hub.explore");

  return (
    <CharacterRailCard
      scopeLine={scope.kind === "book" ? <CharacterRailScopeLine scope={scope} /> : null}
      title={t("title")}
    >
      <CharacterExploreRegion {...regionProps} />
    </CharacterRailCard>
  );
}

function ExploreSkeleton() {
  const t = useTranslations("common");

  return (
    <div aria-busy className="flex flex-col gap-2" role="status">
      <span className="sr-only">{t("loading")}</span>
      {CHARACTER_EXPLORE_ACTIONS.map((action) => (
        <Skeleton className="h-12 w-full rounded-lg" key={action} />
      ))}
    </div>
  );
}
