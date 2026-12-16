import { SquareCheckBig } from "lucide-react";

import { Button } from "@/components/ui/button";

type SelectionModeToggleProps = {
  enterLabel: string;
  exitLabel: string;
  isSelecting: boolean;
  onToggle: () => void;
};

export function SelectionModeToggle({
  enterLabel,
  exitLabel,
  isSelecting,
  onToggle,
}: SelectionModeToggleProps) {
  return (
    <Button
      aria-pressed={isSelecting}
      className="h-10 max-sm:size-11 max-sm:px-0"
      onClick={onToggle}
      variant={isSelecting ? "secondary" : "outline"}
    >
      <SquareCheckBig aria-hidden />
      <span className="max-sm:sr-only">{isSelecting ? exitLabel : enterLabel}</span>
    </Button>
  );
}
