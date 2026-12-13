import type { ReactNode, Ref } from "react";

import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type CharacterRailCardProps = {
  children: ReactNode;
  meta?: ReactNode;
  ref?: Ref<HTMLDivElement>;
  scopeLine?: ReactNode;
  title: string;
};

export function CharacterRailCard({
  children,
  meta,
  ref,
  scopeLine,
  title,
}: CharacterRailCardProps) {
  return (
    <Card className="min-w-0 gap-4 shadow-detail-block" ref={ref}>
      <CardHeader>
        <CardTitle asChild>
          <h2>{title}</h2>
        </CardTitle>
        {meta === undefined ? null : (
          <CardAction className="self-center text-xs text-muted-foreground tabular-nums">
            {meta}
          </CardAction>
        )}
        {scopeLine}
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">{children}</CardContent>
    </Card>
  );
}
