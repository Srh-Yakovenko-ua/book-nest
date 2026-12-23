import type { ReactNode } from "react";

import { DialogFooter } from "@/components/ui/dialog";

export function OwnSpeciesPanelFooter({ children }: { children: ReactNode }) {
  return (
    <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none border-t border-border px-4 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] sm:px-6">
      {children}
    </DialogFooter>
  );
}
