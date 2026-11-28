import type { Nullable } from "@app/shared";

export type CharacterQualifiedName = {
  name: string;
  qualifier: Nullable<string>;
};

const TRAILING_QUALIFIER = /^(.*?)\s*\(([^()]*)\)\s*$/u;

export function splitCharacterQualifier(displayName: string): CharacterQualifiedName {
  const match = TRAILING_QUALIFIER.exec(displayName);
  if (match === null) return { name: displayName, qualifier: null };
  const name = (match[1] ?? "").trim();
  if (name.length === 0) return { name: displayName, qualifier: null };
  const qualifier = (match[2] ?? "").trim();
  return { name, qualifier: qualifier.length === 0 ? null : qualifier };
}
