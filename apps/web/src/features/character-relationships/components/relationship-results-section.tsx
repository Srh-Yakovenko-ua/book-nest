import type { ReactNode, Ref } from "react";

type RelationshipResultsSectionProps = {
  children: ReactNode;
  ref: Ref<HTMLElement>;
};

export function RelationshipResultsSection({ children, ref }: RelationshipResultsSectionProps) {
  return (
    <section
      className="flex scroll-mt-[calc(var(--shell-header-height)+1rem)] flex-col gap-4"
      ref={ref}
    >
      {children}
    </section>
  );
}
