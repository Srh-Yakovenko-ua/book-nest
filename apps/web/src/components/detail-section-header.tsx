import type { ReactNode, Ref } from "react";

type DetailSectionHeaderProps = {
  actions?: ReactNode;
  description?: ReactNode;
  id?: string;
  ref?: Ref<HTMLHeadingElement>;
  title: ReactNode;
};

export function DetailSectionHeader({
  actions,
  description,
  id,
  ref,
  title,
}: DetailSectionHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2
          className="font-heading text-lg text-ink outline-none sm:text-xl"
          id={id}
          ref={ref}
          tabIndex={ref === undefined ? undefined : -1}
        >
          {title}
        </h2>
        {isBlank(description) ? null : (
          <div className="text-sm text-muted-foreground tabular-nums">{description}</div>
        )}
      </div>
      {isBlank(actions) ? null : <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

function isBlank(node: ReactNode): boolean {
  return node === undefined || node === null || node === false;
}
