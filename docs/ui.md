# UI conventions

The app has one set of primitives for actions and dialogs. New UI should reuse
them instead of restyling raw elements, so the same action does not look or
behave differently from screen to screen.

## Surfaces and cards

Page canvas is `bg-background` (white / `#0a0a0a`); the shell keeps its own
layers: header `gray-100` / `gray-800`, sidebar `gray-50` / `gray-900`.
Content cards reuse the constants in
[`app/components/surface.ts`](../app/components/surface.ts):

| Constant           | Surface                                                                                 | Use                                                  |
| ------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `cardClass`        | `rounded-xl border bg-white p-4 shadow-sm sm:p-6 dark:border-gray-700 dark:bg-gray-900` | Page panels, forms, stat cards, empty-state wrappers |
| `listCardClass`    | Same surface without padding, `overflow-hidden`                                         | Lists whose rows are separated with `divide-y`       |
| `insetCardClass`   | `rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950`      | Rows or positions nested inside a card               |
| `outlineCardClass` | Dashed `rounded-xl` border, transparent background                                      | Empty or placeholder states                          |

- Never use `dark:bg-gray-950` for a top-level card: it matches the dark page
  canvas and the card disappears. Use the `dark:bg-gray-900` card surface.
- Always pair light borders with a dark variant (`border-gray-200` +
  `dark:border-gray-700`); never leave `border-gray-100` or `border` without
  an explicit colour.
- Prefer `gray-*` tokens in new UI; `slate-*` belongs to legacy admin styling.
- Keep the radius/padding scale: primary card `rounded-xl p-4 sm:p-6`, nested
  row `rounded-lg p-4`, one `shadow-sm` on primary cards (no custom shadows).
- Alerts and callouts use `rounded-lg border p-4 text-sm` (amber for warnings,
  blue for information, red for errors), never a full-bleed color block.
- Floating labels must match the surface behind them. On a primary card the
  field is `gray-950` in dark mode while the card is `gray-900`, so
  `fieldLabelClass` splits the label background at the border with a hard
  50/50 gradient (`gray-900` above, `gray-950` below). This relies on the
  label being `-top-2` with a `1rem` line height; do not add vertical padding
  to a floating label. Inside an inset card use `bgInset` with
  `insetFieldLabelClass` (`dark:bg-gray-950`).
- Modals and menus are an overlay layer and keep their own `dark:bg-gray-800`
  surface.
- The invoice list reserves a full page in `LIST_HEIGHT`: mobile rows are
  bounded to 2 lines for the number, 1 line for the customer name and dispatch,
  and 3 lines for the status; desktop rows stay at one-line height. When
  changing row padding or line clamps, update `InvoicesSkeleton` and
  `LIST_HEIGHT` together so short pages keep the same height.

## Buttons

`Button` and `LinkButton` in
[`app/components/Button.tsx`](../app/components/Button.tsx) share one class
builder. Pick the variant by meaning, not by page:

| Variant        | Use for                                              |
| -------------- | ---------------------------------------------------- |
| `primary`      | The main action of a view or dialog (neutral black)  |
| `secondary`    | Cancel, back, and other non-destructive alternatives |
| `ghost`        | Low-emphasis inline actions                          |
| `danger`       | Destructive actions that need a filled button        |
| `danger-ghost` | Destructive inline actions, such as "remove"         |

Sizes are `sm`, `md` (default), `lg`, and `icon`; use `fullWidth` for a button
that spans its form column. Pass `loading` to overlay the spinner on the
existing label, set `aria-busy`, and disable the button in one step; keep the
label static instead of swapping it for "saving…" so the button does not
change width. Navigation that looks like a button uses `LinkButton` with the
same props; a disabled `LinkButton` is removed from the tab order and ignores
clicks.

Actions, inline links and focus rings are neutral ink; blue is a semantic
colour for informational callouts and the "pending" series, not for actions,
links or focus.

## Links and focus

Inline text links reuse `linkClass` from
[`app/components/surface.ts`](../app/components/surface.ts): neutral ink with
a permanent underline, so a link is never recognised by colour alone.
Button-shaped navigation uses `LinkButton` instead of restyling a link.

Keyboard focus is one global rule in
[`app/globals.css`](../app/globals.css): `:focus-visible` draws a 2px
`--foreground` outline with a 2px offset (`#0a0a0a` in light, `#fafafa` in
dark). Components do not restyle it. The only allowed changes are the outline
colour for invalid fields (error red) and an inset ring where a scroll container
would clip an outline (the admin tabs). Never remove the ring with `outline-none`
unless an equivalent focus indicator stays visible.

Cursors follow the same idea, also in [`app/globals.css`](../app/globals.css):
enabled buttons, tabs, selects, checkboxes and file inputs show `pointer`,
disabled controls and `aria-disabled` links show `not-allowed`, and text fields
keep the caret. Do not put `cursor-pointer` on a control that can be disabled —
a utility beats the disabled rule. Non-control rows (menu items, select options)
keep their own `cursor-pointer`.

## Modals

All dialogs render through [`app/components/Modal.tsx`](../app/components/Modal.tsx).
It provides the blurred backdrop (`z-300`), header with title/subtitle and close
button, optional footer, focus trap, Escape handling, body scroll lock, and
focus restoration. Do not build another overlay: a page renders `Modal` only
while the dialog is open, and `closeDisabled` blocks both Escape and the close
button while a mutation is pending.

- Every dialog has a visible title and an accessible close label.
- Footer actions sit in the order secondary, then primary; destructive
  confirmations use `tone="danger"` on `ConfirmationModal` or the `danger`
  button variant.
- Forms inside a dialog keep their submit button in the footer with
  `type="submit" form="<form-id>"`.
- Long content owns its scroll area through `bodyClassName`; the header and
  footer stay visible.

Small icon-only controls use
[`app/components/IconButton.tsx`](../app/components/IconButton.tsx) and must
have a `label`.

## Dashboard

`DashboardSection` on `/` is the operational start of the day, not a second
statistics screen. The summary cards (`Offene Forderungen`, `Überfällig`,
`Entwürfe`, `Rückzahlung offen`) are links to the invoice list with the matching
URL filters; `Überfällige Rechnungen` lists the five oldest overdue invoices and
`Letzte Rechnungen` the five newest documents, each row linking to
`/invoices?q=<number>` (a storno row also passes `type=all`, because the list
filters by invoices by default). Only dispatched open invoices (plus partial
stornos) count as receivables; unsent drafts are counted on their own. With no
invoices at all, the page shows a welcome card instead of four zero cards.

## Statistics

`/statistics` is its own sidebar entry (`Header/components/NavItems.tsx`), shown
only to organization admins. The page (`app/(app)/statistics/page.tsx`) redirects
members to `/` and `GET /api/organization/stats` answers them `403`, so the data
is not reachable through the API either. The section lives in
`app/components/StatisticsSection/` and uses the same definition as the dashboard
for `Offene Forderungen`, `Überfällig`, `Erwartet` and the receivables aging
(`Fälligkeitsstruktur`, due date = invoice date + the 30-day payment term) as a
snapshot of today, independent of the selected range; the range scopes revenue,
the cancellation volume, the monthly charts (`Umsatzübersicht`, `Zahlungsverlauf`),
payment methods and delivery channels, the VAT breakdown, top customers, the
customer structure (business/private, new/returning), invoice count and
average payment days.

The Mahnwesen rule is shared: `lib/invoice-overdue.ts` feeds the list's
`overduePaymentLevel`, the `status=overdue` list filter (`overdueInvoiceWhere`),
the statistics endpoint and the dashboard, so overdue means the same everywhere.
The list's `Überfällig` status exists only for invoices (`STATUSES_BY_TYPE`).

## Loading states

Pick the loading UI by scope, never by which component happened to be nearby:

| Situation                        | Primitive                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Initial page load                | `PageLoader` inside the content column; the header and sidebar stay visible                            |
| Lists, tables, dashboards        | `Skeleton` blocks that mirror the final layout; container has `aria-busy` and an accessible label      |
| Pagination or filter refetch     | keep the old data, mark the region `aria-busy`, optionally lower opacity — no overlay                  |
| Button submit or mutation        | `Button loading`; form controls and secondary links are disabled, the form mirrors it with `aria-busy` |
| Blocking export (PDF/XML)        | `LoadingDialog` with the shared blurred backdrop and neutral spinner; the label names the export       |
| Modal body fetch                 | compact `LoadingState` or a skeleton; header and footer remain visible                                 |
| Lazy chart library or logo image | a `Skeleton` in the reserved frame, never an empty hole                                                |

All loading colours are neutral (`gray-200`/`gray-700` skeletons, gray spinner
and text); blue is not a loading accent. Use `motion-reduce:animate-none` on
every spinner and pulse. `PageLoader` and `LoadingState` announce their label
with `role="status"`; decorative skeletons carry `aria-hidden`. Labels belong
to the page (`company.loading`, `invoice.loading`, …) — do not reuse a
company-specific text for another route.

## Forms and typography

`Input`, `Select`, `TextField`, `CountrySelect`, and `AutoCompleteInput` use
`rounded-lg` fields with floating labels; the label background must match the
surface behind it. Invalid fields use `red-700` / dark `red-400` for text, a
red border and the error colour on the same focus ring, never colour alone.

Section headings are `text-lg font-semibold`; dialog titles are compact
uppercase `text-sm font-semibold`. Secondary text stays at WCAG AA contrast
(`gray-600` on light surfaces, `gray-300` on dark).

Accessibility remains part of every UI change: keep keyboard focus visible,
respect `prefers-reduced-motion`, and run `tests/e2e/wcag.spec.ts` when a
dialog or shared control changes.
