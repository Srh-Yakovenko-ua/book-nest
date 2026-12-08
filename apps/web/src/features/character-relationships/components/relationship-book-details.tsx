import type { ReactNode } from "react";

type RelationshipBookDetailsProps = {
  children: ReactNode;
  note: string;
  title: string;
};

export function RelationshipBookDetails({ children, note, title }: RelationshipBookDetailsProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h3 className="font-heading text-sm font-semibold text-foreground">{title}</h3>
        <span className="text-xs text-muted-foreground">{note}</span>
      </div>
      <div className="flex min-w-0 flex-col divide-y divide-border rounded-xl border border-border bg-card">
        {children}
      </div>
    </div>
  );
}
