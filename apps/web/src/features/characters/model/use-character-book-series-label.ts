import type { BookCharacterView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

export function useCharacterBookSeriesLabel() {
  const t = useTranslations("characters.page");

  return (series: BookCharacterView["book"]["series"]): Nullable<string> => {
    if (series === null) return null;
    if (series.partNumber === null) return series.name;
    return t("seriesPart", { name: series.name, part: series.partNumber });
  };
}
