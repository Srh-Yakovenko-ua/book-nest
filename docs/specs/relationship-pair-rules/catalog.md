# Relationship pair rules: catalog and test plan

Status: fixed before implementation, 2026-12-07. Scope decided by the maintainer in the Relationship Create V2.1 run.

Paths: `S` = `packages/shared/src`, `A` = `apps/api/src/modules/characters`, `W` = `apps/web/src/features/character-relationships`.

## Principles

Book Nest describes fictional worlds: fantasy, science fiction, mythology, time loops, incestuous dynasties. A rule exists only where a combination is an unambiguous data-structure error or is worth a second look. Everything the catalog does not list is compatible.

Three severities:

- **block**: the save is refused. Only self-references, exact and mirrored duplicates (both already enforced), direct mutual biological parenthood and biological kinship types that exclude each other by definition.
- **warning**: the save needs one explicit confirmation. Unusual family combinations, contradictory romantic feelings, mutual command, supernatural paradoxes.
- **info**: a hint with no confirmation. Redundant pairs where one relationship already implies the other.

Two relationships active in the same book are not treated as simultaneous: one book can span several periods of the story. No rule is about time.

Out of scope: contradictions across the whole graph beyond the existing lineage cycle check, any change to the relationship history model, removing relationship types, changing relationships that already exist.

## Normalization

Every catalog relationship is reduced to a canonical form before matching.

- A directed type with an inverse becomes its canonical side with the endpoints swapped when needed. Canonical sides: `biological_parent_of`, `adoptive_parent_of`, `step_parent_of`, `guardian_of`, `ancestor_of`, `commander_of`, `leader_of`, `employer_of`, `master_of`, `rules_over`, `creator_of`, `summoner_of`, `possesses`, `mentor_of`, `teacher_of`, `healer_of`, `protector_of`, `hunts`, `betrayed`. So `biological_child_of` Y→X is `biological_parent_of` X→Y.
- A directed type without an inverse stays as it is: `clone_of`, `reincarnation_of`, `romantic_interest_of`, `unrequited_love_for`, `trusted_by`, `distrusts`, `opposes`.
- A symmetric type has no direction.
- `custom` relationships are never matched by a rule. They keep the existing duplicate check by normalized name.

For two directed canonical relationships between the same X and Y, the direction relation is **same** (both start at X) or **opposite**. A rule names the relation it needs: `same`, `opposite` or `any`. A rule is symmetric in which side is the existing relationship and which is the candidate.

## Catalog

Each rule is one declarative entry in `S/character-relationship-pair-rules.ts`: an id, two type sets, a direction relation and a severity. The web and the API import the same catalog and the same evaluator.

### block

| Id                               | Left                   | Right                   | Direction | Why                                                                                     |
| -------------------------------- | ---------------------- | ----------------------- | --------- | --------------------------------------------------------------------------------------- |
| `mutual_biological_parent`       | `biological_parent_of` | `biological_parent_of`  | opposite  | each would be the other's biological parent                                             |
| `biological_parent_full_sibling` | `biological_parent_of` | `sibling_of`, `twin_of` | any       | full siblings share both parents, so a parent of one's full sibling is one's own parent |
| `full_and_half_sibling`          | `sibling_of`           | `half_sibling_of`       | any       | full and half siblings exclude each other by definition                                 |

### warning

| Id                           | Left                                                                          | Right                                                                     | Direction                                                 | Why it is unusual                                                       |
| ---------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `mutual_parenthood`          | `biological_parent_of`, `adoptive_parent_of`, `step_parent_of`, `ancestor_of` | same set                                                                  | opposite, except the biological pair covered by the block | mutual adoption, step parents of each other, time loops                 |
| `biological_and_step_parent` | `biological_parent_of`                                                        | `step_parent_of`                                                          | same                                                      | a step parent is by definition not the biological parent                |
| `lineage_and_half_sibling`   | `biological_parent_of`, `ancestor_of`                                         | `half_sibling_of`                                                         | any                                                       | possible only through incest, as in dynasty sagas                       |
| `ancestor_and_full_sibling`  | `ancestor_of`                                                                 | `sibling_of`, `twin_of`                                                   | any                                                       | possible only through a time loop                                       |
| `step_parent_and_sibling`    | `step_parent_of`                                                              | `sibling_of`, `half_sibling_of`, `twin_of`, `step_sibling_of`             | any                                                       | the step parent would have married their own parent or sibling's parent |
| `lineage_and_step_sibling`   | `biological_parent_of`, `ancestor_of`                                         | `step_sibling_of`                                                         | any                                                       | requires parents of a lineage to marry into it                          |
| `blood_and_step_sibling`     | `step_sibling_of`                                                             | `sibling_of`, `half_sibling_of`, `twin_of`                                | any                                                       | step siblings share no parent                                           |
| `twin_and_half_sibling`      | `twin_of`                                                                     | `half_sibling_of`                                                         | any                                                       | only heteropaternal twins                                               |
| `unrequited_but_returned`    | `unrequited_love_for`                                                         | `mutual_romantic_interest`; `romantic_interest_of`; `unrequited_love_for` | any; same; opposite                                       | a returned feeling is not unrequited                                    |
| `mutual_command`             | each of `commander_of`, `leader_of`, `employer_of`, `master_of`, `rules_over` | the same type                                                             | opposite                                                  | each commands the other                                                 |
| `supernatural_paradox`       | each of `clone_of`, `reincarnation_of`, `creator_of`, `possesses`             | the same type                                                             | opposite                                                  | each is the other's clone, past life, creator or possessor              |

`romantic_interest_of` names the object of the feeling: "A is a romantic interest of B" means that B is drawn to A. `unrequited_love_for` names the one who loves: "A has an unrequited love for B". So A `unrequited_love_for` B together with B `romantic_interest_of` A states the same feeling twice and gets no rule, while A `unrequited_love_for` B together with A `romantic_interest_of` B says that B returns the feeling and warns.

### info

| Id                                 | Left                       | Right                             | Direction | Hint                                                      |
| ---------------------------------- | -------------------------- | --------------------------------- | --------- | --------------------------------------------------------- |
| `parent_implies_ancestor`          | `biological_parent_of`     | `ancestor_of`                     | same      | a parent is already an ancestor                           |
| `twin_implies_sibling`             | `twin_of`                  | `sibling_of`                      | any       | twins are already siblings                                |
| `relative_is_less_specific`        | `relative_of`              | every other `family` catalog type | any       | the specific relationship already says they are relatives |
| `best_friend_implies_friend`       | `best_friend_of`           | `friend_of`                       | any       | a best friend is already a friend                         |
| `acquaintance_and_friend`          | `acquaintance_of`          | `friend_of`, `best_friend_of`     | any       | friendship already implies acquaintance                   |
| `mutual_interest_covers_one_sided` | `mutual_romantic_interest` | `romantic_interest_of`            | any       | the mutual interest already covers it                     |
| `one_sided_interest_both_ways`     | `romantic_interest_of`     | `romantic_interest_of`            | opposite  | two one-sided interests can be one mutual interest        |
| `spouse_covers_partner`            | `spouse_of`                | `partner_of`                      | any       | a spouse is already a partner                             |

### Compatible by design

These combinations get no rule, and the tests pin some of them as negatives:

- friendship and enmity, alliance and conflict, trust and distrust, betrayal by a friend;
- family and romance, including spouses who are siblings or parent and child;
- legal and biological kinship: a biological parent who also adopts, a guardian of anyone, an adoptive parent of a sibling;
- mutual guardianship, and a child who is the guardian of a parent;
- spouse and former spouse, partner and former partner, engagement and marriage, unrequited love and marriage;
- mutual mentoring, teaching, healing, protection, hunting, summoning;
- different hierarchies in opposite directions, such as a commander who is the subordinate's employee;
- any `custom` relationship.

## Genealogical cycles

Cycle checking gets its own semantics, separate from how family roles are displayed.

- `S` carries one ancestry role, `lineageRole`, defined only for `biological_parent_of`, `biological_child_of`, `ancestor_of`, `descendant_of`. The broader `familyRole` it replaced is gone. Family tree generations come from the API's own lineage map (`LINEAGE_RULES` in `family-tree.ts`), not from `S`.
- The write-time cycle check walks only lineage edges. A cycle through at least one intermediate character is a `lineage_cycle` warning (time loops stay possible). A direct mutual pair is left to the pair rules, so it is reported once: `mutual_biological_parent` blocks, `mutual_parenthood` warns.
- Guardian and ward never take part in cycle checking. This removes the false conflict where a child who is the guardian of a parent, or two characters who are each other's guardians at different times, were refused.
- Adoptive and step relationships take part only through the direct pair rules, never through longer cycles. Adopting one's own grandparent is legally odd but not a paradox.
- The read-side graph diagnostic in `A/domain/character-graph.ts` uses `lineageRole` too, so a guardian loop no longer shows as a family cycle. The family tree layout keeps its own cycle breaking over parent links, because a layout cannot contain a loop.

## API

- Create and update inputs drop `allowFamilyCycle` and gain `confirmWarnings: boolean`, default `false`. One confirmation covers every warning, pair rules and cycle alike.
- The service evaluates the rules inside the same `TransactionRunner.run(...)` that writes the relationship, after the self-reference and duplicate checks. It loads every relationship of the pair in both directions (excluding the one being edited) and the lineage edges.
- Any block: `409` with code `relationship_rule_conflict`. Otherwise, any warning without `confirmWarnings`: `409` with code `relationship_rule_warning`. Details for both: `{ findings: [{ rule, severity, relationshipId }] }`. Info findings never reach the API response.
- Spoiler protection: when the related relationship has a type spoiler in any of its book states, its finding carries `rule: null`, so the response never reveals its type. A cycle finding carries `relationshipId: null`.
- On update the rules run only when the edge identity changes: type, custom type, direction or participants. Editing book states or the description of a relationship that already breaks a rule stays possible, and nothing already stored is changed.
- `family_cycle_detected` stays as the code of the read-side graph diagnostic.

## Web

- The create dialog evaluates the catalog before submit against the relationships of the pair it already loads for the "already related" block. Relationships with a hidden type are skipped there, so the server stays the authority for them.
- Findings render in the slot of the existing duplicate and family-cycle notices, as one block, with no new modal:
  - a block uses the error tone, keeps the create button `aria-disabled` and moves focus to the notice on click, like the duplicate notice;
  - warnings are listed together with a single "confirm and save" action that resends with `confirmWarnings: true`;
  - info hints are a quiet list with no action.
- A server `relationship_rule_warning` or `relationship_rule_conflict` fills the same block. A finding with `rule: null` shows a generic sentence that names neither type.
- The edit form uses the same block, driven by the server response, plus the pre-check when the pair list is available.
- Copy names the related relationship through the gender-aware pair title (`relationships.pairTitles`) and gives a short reason without "X or Y" kin wording.

## Target tests

Expected values come from this document.

**Evaluator** (`A/domain/character-relationship-pair-rules.test.ts`, next to the duplicate rule test):

1. Normalization: an inverse type and its canonical side give the same findings, and symmetric types match in either order.
2. block: one positive per rule, each tried with the existing and the candidate swapped, and `mutual_biological_parent` written once with `biological_child_of`.
3. warning: one positive per rule, plus the neighbouring negative that proves the boundary. `mutual_parenthood` excludes the biological pair, which blocks. `biological_and_step_parent` in the opposite direction is `mutual_parenthood` instead.
4. info: one positive per rule.
5. Compatible: each bullet of "Compatible by design" gives no finding, including `custom` against every severity's types.
6. Several existing relationships give several findings, sorted block, then warning, then info.

**Cycle semantics** (`A/domain/character-relationship-graph.test.ts` or the existing cycle test):

1. Guardian and ward edges never produce a finding, whether a loop or a child who is the guardian of a parent.
2. Adoptive and step edges do not join longer cycles.
3. A biological cycle through an intermediate character is a `lineage_cycle` warning.
4. A direct mutual pair produces no cycle finding, because the pair rules own it.
5. The graph read diagnostic ignores a guardian loop and still reports a biological loop.

**Service** (`A/application/character-relationships.service.test.ts`):

1. Create with a block gives `relationship_rule_conflict` and writes nothing.
2. Create with a warning gives `relationship_rule_warning`. The same request with `confirmWarnings` creates the relationship.
3. A pair warning and a lineage cycle come back in one response, and one confirmation saves.
4. Info findings never stop a save.
5. Update changing the type runs the rules, excluding the edited relationship itself. A book state or description edit of a stored relationship that breaks a rule is saved.
6. A related relationship with a type spoiler gives `rule: null`.
7. The repository receives the transaction client.

**Controller** (`A/api/character-relationships.controller.test.ts`): a create refused with a block; a warning followed by a confirmed create; an update refused with a warning; a body with the retired `allowFamilyCycle` refused by the strict schema.

**Web model**: the pre-check maps the pair list to findings and skips hidden types; the save error maps both new codes and `rule: null`.

**Web components** (create dialog and edit form): a block in the notice slot with the create button `aria-disabled`; several warnings in one block with one confirm that sends `confirmWarnings: true` once; info hints with no action; generic copy for `rule: null`; an edit warning from the server confirmed and saved.
