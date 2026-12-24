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
that spans its form column. Pass `loading` to show the spinner, set
`aria-busy`, and disable the button in one step. Navigation that looks like a
button uses `LinkButton` with the same props.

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
