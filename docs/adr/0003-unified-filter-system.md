# Advanced filters share one sheet and one lifecycle

Every catalog page opens its advanced filters in a right-hand sheet. Until December 2026 each page built that sheet by hand: about twenty copies of the trigger, header, scroll body and footer, plus one feature-local abstraction for the relationship graph. The copies drifted. Reset meant three different things, a page with an inverted range could still apply it, the trigger badge counted values on one page and groups on the next, and a Tailwind specificity clash kept every sheet at 384 px instead of the intended 448 px.

## Decision

Advanced filters are built from shared pieces:

- `components/filters/filter-sheet.tsx` renders the trigger, the header with title, description and close button, the scrolling body and the footer. It is controlled and knows nothing about URLs, queries or features.
- `hooks/use-filter-draft.ts` owns the deferred lifecycle.
- `components/filters/filter-section.tsx` labels each group of controls for assistive technology.
- `components/filters/fields/` holds the range and presence fields; `lib/filters/` holds range validation, the active dimension count and the facet option merge.
- `components/catalog/active-filters.tsx` draws the chips under the toolbar on every page.

Feature-specific fields stay in their features, under `features/<name>/components/filters/` where more than one page shares them.

## Lifecycle

Deferred is the default. Opening takes a fresh snapshot of the applied filters, edits change only the draft, Reset returns the draft to the defaults and keeps the sheet open, and Apply commits once and closes. Closing by the X, Escape, the overlay or navigation drops the draft without asking. Apply is disabled while any field is invalid, and an unchanged draft closes without touching the URL. If the applied filters or the page scope change while the sheet is open, the stale draft closes.

Live mode exists for the book timeline only, where every change is applied at once and the primary button is Done. A new live sheet needs a reason as strong as the timeline's.

## Counts

The trigger badge counts applied groups of criteria that differ from their defaults: three authors, two genres and one range count as three. Quick presets, search, sort, view and the fixed page scope never count. Facet counts in the sheet and quick filter counts are separate numbers with their own rules; quick counts still follow [ADR 0001](./0001-quick-filter-counts-follow-the-query.md).

## Ownership and facets

The page that owns the URL state turns an applied draft into one state update through its existing adapter. The shell and the hook never see the URL. Facet options keep the model each page already has, scope-based or contextual, and selected values always keep a label: current options first, then stable labels from the same scope, then the page's resolver, then a loading label while that source is still on its way, then a localized "unavailable" label, never a raw id. An unknown count shows no number; zero is a confirmed zero. The chips under the toolbar show one chip per applied value with no "+N" collapse, and removing a chip or clearing all of them applies at once, without the sheet.

## Consequences

A new advanced filter sheet uses these pieces instead of composing `Sheet` by hand, and a behaviour change to filters lands in one place. Pages lose the freedom to invent their own reset or apply rules.

Out of scope: a universal query hook, a schema-driven filter renderer, a global filter store, backend changes, and the informational sidebars, inline quick filters and forms around the sheets.
