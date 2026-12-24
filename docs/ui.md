# UI conventions

The app has one set of primitives for actions and dialogs. New UI should reuse
them instead of restyling raw elements, so the same action does not look or
behave differently from screen to screen.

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

Blue is an accent for links and focus rings, not the primary action colour.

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

## Loading states

Pick the loading UI by scope, never by which component happened to be nearby:

| Situation                        | Primitive                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Initial page load                | `PageLoader` inside the content column; the header and sidebar stay visible                            |
| Lists, tables, dashboards        | `Skeleton` blocks that mirror the final layout; container has `aria-busy` and an accessible label      |
| Pagination or filter refetch     | keep the old data, mark the region `aria-busy`, optionally lower opacity — no overlay                  |
| Button submit or mutation        | `Button loading`; form controls and secondary links are disabled, the form mirrors it with `aria-busy` |
| Blocking export (PDF/XML)        | `LoadingDialog` with the shared blurred backdrop and neutral spinner                                   |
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
surface behind it. Invalid fields use `red-700` / dark `red-400` for text and
the documented focus ring, never colour alone.

Section headings are `text-lg font-semibold`; dialog titles are compact
uppercase `text-sm font-semibold`. Secondary text stays at WCAG AA contrast
(`gray-600` on light surfaces, `gray-300` on dark).

Accessibility remains part of every UI change: keep keyboard focus visible,
respect `prefers-reduced-motion`, and run `tests/e2e/wcag.spec.ts` when a
dialog or shared control changes.
