import type { ReactNode } from "react";

import { DialogFooter } from "@/components/ui/dialog";

export const BOOK_PICKER_DIALOG_CONTENT =
  "max-h-[calc(var(--visible-viewport-height,100dvh)-2rem)] overflow-y-auto sm:max-w-3xl max-md:[&>button:last-child]:top-2 max-md:[&>button:last-child]:right-2 max-md:[&>button:last-child]:size-11";

export function BookPickerDialogFrame({
  children,
  footer,
  header,
}: {
  children: ReactNode;
  footer: ReactNode;
  header: ReactNode;
}) {
  return (
    <div className="flex max-h-[calc(var(--visible-viewport-height,100dvh)-5.25rem)] min-w-0 flex-col gap-3 md:gap-4">
      <div className="shrink-0 max-md:pr-8">{header}</div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">{children}</div>
      <DialogFooter className="mx-0 mb-0 shrink-0 flex-row flex-wrap justify-end p-0 max-md:[&>button]:min-h-11 max-md:[&>button]:flex-1">
        {footer}
      </DialogFooter>
    </div>
  );
}
