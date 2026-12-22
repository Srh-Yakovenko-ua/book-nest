import { BOOK_TAGS_MAX } from "@app/shared";
import { useTranslations } from "next-intl";

export function BookTagsHint({ count, id }: { count: number; id: string }) {
  const t = useTranslations("books.classification");

  function hint(): string {
    if (count > BOOK_TAGS_MAX) return t("tagsOverLimit");
    if (count === BOOK_TAGS_MAX) return t("tagsLimitReached", { max: BOOK_TAGS_MAX });
    return t("tagsHint", { max: BOOK_TAGS_MAX });
  }

  return (
    <p
      className="flex items-start justify-between gap-3 text-xs text-muted-foreground"
      id={id}
      role="status"
    >
      <span className="min-w-0">{hint()}</span>
      <span className="shrink-0 tabular-nums">{t("tagsCount", { count, max: BOOK_TAGS_MAX })}</span>
    </p>
  );
}
