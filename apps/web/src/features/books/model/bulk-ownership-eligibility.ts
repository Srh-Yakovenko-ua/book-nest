import type { BulkOwnershipTarget, Nullable, OwnershipStatus } from "@app/shared";

import { bulkOwnershipSourceAllowed, ownershipStatusUsesLoan } from "@app/shared";

export type BulkOwnershipSkipReason = "loan" | "same" | "transit" | "transition";

type BulkOwnershipEligibility = {
  eligible: number;
  skipped: Record<BulkOwnershipSkipReason, number>;
};

type BulkRemovalLabel = "removeMixed" | "removeOwned" | "removeWishlist";

export function bulkOwnershipEligibility({
  sources,
  target,
}: {
  sources: readonly OwnershipStatus[];
  target: BulkOwnershipTarget;
}): BulkOwnershipEligibility {
  const skipped: Record<BulkOwnershipSkipReason, number> = {
    loan: 0,
    same: 0,
    transit: 0,
    transition: 0,
  };
  let eligible = 0;
  for (const current of sources) {
    if (bulkOwnershipSourceAllowed({ current, target })) {
      eligible += 1;
      continue;
    }
    skipped[skipReason({ current, target })] += 1;
  }
  return { eligible, skipped };
}

export function bulkRemovalLabel(sources: Nullable<readonly OwnershipStatus[]>): BulkRemovalLabel {
  if (sources === null) return "removeMixed";
  const hasOwned = sources.includes("owned");
  const hasWanted = sources.includes("want_to_buy");
  if (hasOwned && !hasWanted) return "removeOwned";
  if (hasWanted && !hasOwned) return "removeWishlist";
  return "removeMixed";
}

function skipReason({
  current,
  target,
}: {
  current: OwnershipStatus;
  target: BulkOwnershipTarget;
}): BulkOwnershipSkipReason {
  if (current === target) return "same";
  if (ownershipStatusUsesLoan(current)) return "loan";
  if (current === "in_transit") return "transit";
  return "transition";
}
