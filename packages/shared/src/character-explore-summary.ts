import { z } from "zod";

import { RelationshipCategoryCountsSchema } from "./character-relationships-list.js";
import { CountSchema } from "./internal.js";

export const CharacterBookExploreSummaryViewSchema = z.object({
  bookId: z.string(),
  factsCount: CountSchema,
  graph: z.object({
    canExploreFamilyTree: z.boolean(),
    canExplorePerson: z.boolean(),
  }),
  notesCount: CountSchema,
  relationships: z.object({
    categoryCounts: RelationshipCategoryCountsSchema,
    relatedCharacterCount: CountSchema,
    relationshipCount: CountSchema,
  }),
});

export type CharacterBookExploreSummaryView = z.infer<typeof CharacterBookExploreSummaryViewSchema>;

export const CharacterExploreSummaryViewSchema = z.object({
  books: z.array(CharacterBookExploreSummaryViewSchema),
  characterId: z.string(),
});

export type CharacterExploreSummaryView = z.infer<typeof CharacterExploreSummaryViewSchema>;
