import type { BookListMembershipView } from "@app/shared";

export type MembershipChange = { added: string[]; removed: string[] };

export function isMembershipApplied({
  change,
  lists,
}: {
  change: MembershipChange;
  lists: BookListMembershipView[];
}): boolean {
  const members = new Set(memberListIds(lists));
  return (
    change.added.every((id) => members.has(id)) && !change.removed.some((id) => members.has(id))
  );
}

export function memberListIds(lists: BookListMembershipView[]): string[] {
  return lists.filter((list) => list.isMember).map((list) => list.id);
}

export function membershipAfter({
  change,
  lists,
}: {
  change: MembershipChange;
  lists: BookListMembershipView[];
}): string[] {
  const kept = memberListIds(lists).filter((id) => !change.removed.includes(id));
  return [...kept, ...change.added.filter((id) => !kept.includes(id))];
}

export function membershipChange({
  baseline,
  current,
}: {
  baseline: readonly string[];
  current: readonly string[];
}): MembershipChange {
  return {
    added: current.filter((id) => !baseline.includes(id)),
    removed: baseline.filter((id) => !current.includes(id)),
  };
}
