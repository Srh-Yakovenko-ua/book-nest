"use client";

import type { BookCharacterView, Nullable } from "@app/shared";

import { GitFork, Network } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  getCharacterFamilyTreePath,
  getCharacterGraphWorkspacePath,
} from "@/features/character-relationships";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import { resolveCharacterExploreTarget } from "../model/character-explore-target";
import { CharacterExploreBookDialog } from "./character-explore-book-dialog";
import { CharacterRailCard } from "./character-rail-card";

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
  order: ["person", "tree"],
} as const;

type CharacterExploreAction = keyof typeof CHARACTER_EXPLORE.actions;

type CharacterExploreCardProps = {
  appearances: readonly BookCharacterView[];
  characterId: string;
  onOpenBooks: () => void;
  selectedBookId: Nullable<string>;
};

type ExplorePicker = {
  action: CharacterExploreAction;
  open: boolean;
  opener: HTMLButtonElement;
};

export function CharacterExploreCard({
  appearances,
  characterId,
  onOpenBooks,
  selectedBookId,
}: CharacterExploreCardProps) {
  const t = useTranslations("characters.page.hub.explore");
  const [picker, setPicker] = useState<Nullable<ExplorePicker>>(null);
  const target = resolveCharacterExploreTarget({ appearances, selectedBookId });

  if (target.kind === "unlinked") {
    return (
      <CharacterRailCard title={t("title")}>
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">{t("unlinked")}</p>
          <Button onClick={onOpenBooks} size="sm" variant="secondary">
            <UiIcon name="book" size={14} />
            {t("unlinkedAction")}
          </Button>
        </div>
      </CharacterRailCard>
    );
  }

  if (target.kind === "direct") {
    return (
      <CharacterRailCard title={t("title")}>
        <ul className="-mx-2 flex flex-col gap-1">
          {CHARACTER_EXPLORE.order.map((action) => (
            <li key={action}>
              <Link
                className={CHARACTER_EXPLORE.itemClassName}
                href={CHARACTER_EXPLORE.actions[action].pathOf({
                  bookId: target.bookId,
                  characterId,
                })}
              >
                <ExploreItemBody action={action} />
              </Link>
            </li>
          ))}
        </ul>
      </CharacterRailCard>
    );
  }

  return (
    <CharacterRailCard title={t("title")}>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{t("chooseBook")}</p>
        <ul className="-mx-2 flex flex-col gap-1">
          {CHARACTER_EXPLORE.order.map((action) => (
            <li key={action}>
              <button
                aria-haspopup="dialog"
                className={cn(CHARACTER_EXPLORE.itemClassName, "w-full cursor-pointer text-left")}
                onClick={(event) => setPicker({ action, open: true, opener: event.currentTarget })}
                type="button"
              >
                <ExploreItemBody action={action} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      {picker === null ? null : (
        <CharacterExploreBookDialog
          appearances={target.appearances}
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
    </CharacterRailCard>
  );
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
