"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";

import type { RelationshipBookOption } from "../model/relationship-adapter";

import { getCharacterGraphWorkspacePath } from "../model/workspace/graph-workspace-routes";

type RelationshipMapLinkProps = {
  bookOptions: readonly RelationshipBookOption[];
  characterId: string;
  contextBookId: Nullable<string>;
};

export function RelationshipMapLink({
  bookOptions,
  characterId,
  contextBookId,
}: RelationshipMapLinkProps) {
  const t = useTranslations("characters.viewModes");
  const [onlyBook] = bookOptions;
  const directBookId = contextBookId ?? (bookOptions.length === 1 ? onlyBook?.id : undefined);

  if (directBookId !== undefined) {
    return (
      <Button asChild variant="secondary">
        <Link href={getCharacterGraphWorkspacePath({ bookId: directBookId, characterId })}>
          <UiIcon name="share" size={16} />
          {t("openGraph")}
        </Link>
      </Button>
    );
  }
  if (bookOptions.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary">
          <UiIcon name="share" size={16} />
          {t("openGraph")}
          <UiIcon name="chevron-down" size={14} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-xs">
        {bookOptions.map((book) => (
          <DropdownMenuItem asChild key={book.id}>
            <Link href={getCharacterGraphWorkspacePath({ bookId: book.id, characterId })}>
              <UiIcon name="book" size={16} />
              <span className="truncate">{book.title}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
