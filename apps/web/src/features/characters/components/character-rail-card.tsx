import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type CharacterRailCardProps = {
  children: ReactNode;
  title: string;
};

export function CharacterRailCard({ children, title }: CharacterRailCardProps) {
  return (
    <Card className="min-w-0 gap-4 shadow-detail-block">
      <CardHeader>
        <CardTitle asChild>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">{children}</CardContent>
    </Card>
  );
}
