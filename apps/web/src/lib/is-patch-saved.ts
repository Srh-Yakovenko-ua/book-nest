import { hashKey } from "@tanstack/react-query";

export function isPatchSaved({ patch, record }: { patch: object; record: object }): boolean {
  return hashKey([{ ...record, ...patch }]) === hashKey([record]);
}
