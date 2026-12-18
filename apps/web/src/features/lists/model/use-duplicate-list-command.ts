import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { useRouter } from "@/i18n/navigation";

import { useDuplicateList } from "../api/use-duplicate-list";
import { useListHeadingFocusStore } from "./list-heading-focus-store";

export function useDuplicateListCommand(listId: string) {
  const t = useTranslations("lists.manage.toast");
  const router = useRouter();
  const duplicateList = useDuplicateList(listId);
  const requestHeadingFocus = useListHeadingFocusStore((state) => state.request);

  function duplicate() {
    duplicateList.mutate(undefined, {
      onError: () => toast.error(t("error")),
      onSuccess: (created) => {
        toast.success(t("duplicated"));
        requestHeadingFocus(created.id);
        router.push(`/lists/${created.id}`);
      },
    });
  }

  return { duplicate, isPending: duplicateList.isPending };
}
