# Audit: person graph role filters + clear actions

Specs: `docs/person-graph-role-filters-spec.md`, `docs/person-graph-clear-actions-spec.md`. Plan: `tasks.json` in this folder (15 tasks, 11 open decisions, 22 verified assertions). Audited 2026-11-29 on `fix/web-ui-fixes`.

## Why «Біологічна дитина» leaves only Rhaenyra

The dev book stores every parent link as `biological_parent_of` with the parent as source (fixture: 264 `biological_parent_of`, no `*_child_of`). The server keeps an edge only when its stored type is selected (`apps/api/src/modules/characters/domain/character-graph.ts:385-390`, `:844-855`), and only then runs an undirected BFS from the focus (`:667-694`). With `biological_child_of` selected no edge survives, so the BFS only has the centre left. With `biological_parent_of` selected, every parent edge survives and the undirected BFS reaches parents and children alike.

## Rows that are not CONFIRMED

| Claim                                                                                     | Verdict      | Evidence                                                                                                                                   |
| ----------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Partial pairs at `use-graph-tree-labels.ts:20-22`                                         | MOVED        | `INVERSE_TYPES` at :12-17, `LINEAGE_ROLE_TYPES` at :19-26                                                                                  |
| `relationship-filters.tsx`, `relationship-type-search-picker.tsx` are the graph filter UI | FALSE        | list toolbar Sheet and editor single select; the workspace UI is `graph-workspace-filters.tsx` (Popover with a Multiselect Popover inside) |
| The picker trigger can hold a nested clear button                                         | FALSE        | trigger is `Button role=combobox` (`relationship-participant-picker.tsx:98-117`); the clear must be a sibling over the field               |
| Clear keeps filters and depth, closes details, shows «Оберіть персонажа»                  | ALREADY DONE | `use-graph-workspace-state.ts:88`, `graph-workspace-shell.tsx:202-213`, `:748-754`                                                         |
| «Скинути фільтри» in chips and panel call one action                                      | ALREADY DONE | `graph-workspace-shell.tsx:743`, `graph-workspace-toolbar.tsx:242`                                                                         |

## Reach of a backend change

`buildCharacterGraph` also serves the series graph (`character-graph.service.ts:131-147`), and the series characters tab sends focus plus types (`relationship-graph-criteria.ts:81-98`). `computeVisibleGraphEdges` also feeds the path finder and the family tree. A frontend filter in `buildPersonPresentation` (`graph-workspace-presentation.ts:289-357`) reaches only the person tab.

## Decisions to ask in one block

D1 placement, D2 inverse map location and contested pairs, D3 relabel, D4 kept edges, D5 query key, D6 network filter UI, D7 panel pattern, D8 clear and reset scope plus en copy, D9 custom type, D10 reset history and personMode, D13 inline list form. Recommendations are in `tasks.json`.

## Notes outside the tasks

- `relationships.workspace.help.depth` says a step does not depend on direction (`uk.json:11014`). Depth still works that way, but a selected type is now directional. The new explanation next to the types covers this. The help text stays as it is unless the maintainer asks.
- The path explorer reuses the URL `types` with edge semantics (`use-graph-workspace-queries.ts:102-103`). After this change the same chip means a role on the map and an edge type on the path.
- `apps/web/src/messages/*.json` is being edited by another agent at the same time. T7, T11 and T14 change it.

## Help panel (spec 3)

Spec: `docs/person-graph-help-panel-spec.md`, sketch `BookNest character map with help sidebar.png` in this folder. Tasks T18 to T26, decisions D14 to D21, 15 more assertions in `tasks.json`. Audited 2026-11-29.

### Rows that are not CONFIRMED

| Claim                                                                | Verdict      | Evidence                                                                                                     |
| -------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------ |
| `ListDetails` from lucide-react                                      | FALSE        | not in lucide-react 1.28.0; FileText proposed (D14)                                                          |
| Example «Біологічні діти»                                            | FALSE        | the list label is «Біологічна дитина» (`uk.json:10870`)                                                      |
| Help in the details column                                           | ALREADY DONE | filters already take the slot: `graph-person-scene.tsx:61-65`, `:127-130`, shell `:871`, `:895-907`          |
| Restore previous details if the object is still there                | ALREADY DONE | overlay never writes `local.selection`; `reconcileSelection` at shell `:982-999`                             |
| Canvas visible and interactive                                       | ALREADY DONE | non-modal aside (`graph-details-panel.tsx:185-217`), `w-90` wrapper (`graph-person-filters-panel.tsx:92-93`) |
| Direction explanation next to the types                              | ALREADY DONE | `graph-person-filters-panel.tsx:152-160`; only the example is new                                            |
| Counters ⓘ explains the metrics                                      | ALREADY DONE | `panel.person.about`, `aboutPartial`                                                                         |
| Active state of the button                                           | ALREADY DONE | secondary variant styles `aria-expanded` (`button.tsx:17`)                                                   |
| Brief: the «?» serves person, tree, genealogy; person keys go unused | FALSE        | it also renders in network (`graph-workspace-toolbar.tsx:287`, `:437-444`); no `help.*` key becomes unused   |

### Notes outside the tasks

- No i18n cleanup follows from removing the person «?»: `help.click`, `help.depth`, `help.filters`, `help.spoilers` still render in network; `help.spoilers` in tree and genealogy; `help.filters` is the filters panel description (`graph-person-filters-panel.tsx:80`).
- The spec copy speaks to the reader as «ти» (Вибери, твоєму). The rest of the page says «вашому» (`uk.json:10942`, `:11024`). The plan keeps the spec copy verbatim.
- The sketch draws a share glyph for «Знайди шлях»; the spec table says `Route`, which is also the toolbar path button icon (`graph-workspace-toolbar.tsx:282`). The plan follows the table.
- On a phone the details sheet is modal, so the header button cannot be pressed while details are open. «Help over open details, then details back» happens only at medium and wide widths, which is where the target check runs it.
- Desktop focus risk: the details panel focuses its own close button when it reappears with a selection (`graph-person-scene.tsx:414`, `graph-details-panel.tsx:86-96`). The help close relies on `focusTrigger`'s `requestAnimationFrame` running after that effect. T24 and T25 check that focus ends on the header button.
- `graph-workspace-shell.test.tsx` is being edited by another agent; T24 waits for it. T18, T23 and T26 edit `messages/*.json`, as do T7, T11, T14 and T17.

### D7 override: filters leave the details slot

On 2026-11-29 the maintainer moved the relationship filters into a full-height right Sheet, built like the Моя бібліотека filters (`library-advanced-filters.tsx:165-200`, `:505-530`). T26 does the conversion. T8 is superseded and spec 1 §2 bullet 4 is out of scope. The slot mechanism slice B built in `graph-workspace-shell.tsx` stays, and the help panel is now its only occupant (T19, T20). Filters and help need no exclusivity rule. The Sheet is modal and lies over the help, and when the Sheet closes the help is still open.

- The draft conflicts with spec 2 item 2. There, the panel reset and the chips reset are one action. The library reset only empties the draft. D21 recommends that the Sheet reset call `resetFilters` at once.
- The built-in Sheet close is the hardcoded English "Close" (`components/ui/sheet.tsx:47`). T26 uses its own localized close instead. The library filters still show the English label: it predates this work and is not fixed here.
- The search field clears itself on Escape (`graph-person-filters-panel.tsx:110-114`). Radix catches Escape in a document capture listener before that handler runs. Without a guard like `graph-details-panel.tsx:247-253`, Escape in a filled search field would close the Sheet.
