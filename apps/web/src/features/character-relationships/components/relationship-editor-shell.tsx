import type { ReactNode } from "react";

const EDITOR_SHELL = {
  body: "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3 sm:px-6",
  footer:
    "flex shrink-0 flex-col-reverse gap-2.5 border-t border-border px-4 py-3 sm:flex-row sm:justify-end sm:px-6",
} as const;

export function RelationshipEditorBody({ children }: { children: ReactNode }) {
  return <div className={EDITOR_SHELL.body}>{children}</div>;
}

export function RelationshipEditorFooter({ children }: { children: ReactNode }) {
  return <div className={EDITOR_SHELL.footer}>{children}</div>;
}
