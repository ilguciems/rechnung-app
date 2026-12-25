# Manual accessibility check

WCAG 2.1 AA is a product requirement ([product.md](product.md)). Automated
checks cover the repeatable parts; this checklist closes the remaining manual
part, mainly keyboard-only use, a screen-reader smoke test and visual/reflow
inspection.

## Status

| Part                                                                    | State           |
| ----------------------------------------------------------------------- | --------------- |
| Automated checks (`tests/e2e/wcag.spec.ts` and keyboard E2E assertions) | Covered in CI   |
| Manual keyboard / visual / motion pass                                  | To record below |
| NVDA screen-reader smoke test                                           | To record below |

## Automated coverage

`tests/e2e/wcag.spec.ts` runs axe-core with the WCAG 2.1 A/AA tags over the
built app:

- `/sign-in` in light and dark theme;
- `/invoices`, `/invoices/new`, `/company` in light and dark theme;
- validation errors on `/invoices/new`, including red border, label and
  message colour, and the accessible error association;
- the company change confirmation dialog;
- 320 px reflow without horizontal scrolling;
- `prefers-reduced-motion` on the loading screen;
- the skip link as the first keyboard stop.

Keyboard assertions live with the features they protect:

- `company.spec.ts`: the change dialog traps focus, closes with `Escape` and
  returns focus to `Bearbeiten`;
- `storno.spec.ts` and `invoice-form.spec.ts`: dialogs close with `Escape` and
  return focus to the row action button;
- `invoice-form.spec.ts`: the customer autocomplete can be operated with
  `ArrowDown` + `Enter`, and the highlighted option is exposed through
  `aria-activedescendant`.

axe-core still leaves criteria such as focus order, reading order, zoom and
real assistive-technology behaviour to manual testing.

## 1. Keyboard and focus

Use the built app with the mouse untouched. Check light and dark theme.

- [ ] On a fresh page, the first `Tab` shows the skip link; `Enter` moves
      focus to `#main-content`.
- [ ] `Tab` and `Shift+Tab` reach every control in a logical order, with a
      visible focus ring on all backgrounds.
- [ ] The mobile menu opens from the keyboard, its links work, `Escape`
      closes it and focus returns to the menu button.
- [ ] Customer autocomplete: typing opens the list, `ArrowDown`/`ArrowUp`
      change the highlighted option, `Enter` selects it, `Escape` closes it.
- [ ] Country select: typing and arrow keys work, `Enter` picks a country,
      `Escape` reverts the field.
- [ ] Dialogs (`Firmendaten speichern?`, preview, storno, refund, send email)
      receive focus on open, keep `Tab` inside, close with `Escape` and return
      focus to the control that opened them.
- [ ] Delete-last-invoice confirmation closes with `Escape` and returns focus
      to its trigger.
- [ ] No keyboard trap exists outside open dialogs; `Tab` never reaches the
      page behind an open modal.
- [ ] Form errors are visible and reachable directly after the field; the
      invalid field has a red border and red label in both themes.

## 2. NVDA smoke test (about 20–30 minutes)

Windows, Chrome or Edge, NVDA (`Ctrl+Alt+N`). Use browse mode for reading and
forms/focus mode for typing. Use a local test account; do not commit
credentials.

### A. Sign-in

1. Open `/sign-in`; press `Tab` from the address bar.
   - Expect to hear the skip link first, then the logo, language and theme
     controls, then the form.
   - The language button name includes the visible language code (`DE`).
2. Move through e-mail and password fields.
   - Expect the label, type/role and value (or blank) to be announced.
   - The show-password button has a name (`Passwort anzeigen` /
     `Passwort verbergen`).
3. Submit an empty or wrong form.
   - Expect the error to be announced or to be read when returning to the
     field; the field exposes `aria-invalid`.

### B. Onboarding and company

1. Sign in as a user without a company; expect `/onboarding`.
   - The welcome heading and company form are announced; fields have labels
     and descriptions.
2. Create the company, open `/company`.
   - Read the grouped company sections: headings and definition lists make
     the read-only view understandable without seeing the layout.
   - `Bearbeiten` is a named button; the edit form is labelled.
3. Change the company name and press `Speichern`.
   - Expect a dialog named `Firmendaten speichern?` with the warning, each
     changed field (`Vorher:` / `Nachher:`) and the close/cancel/save buttons.
   - `Escape` closes it and focus returns to `Speichern`, keeping the unsaved
     edits.

### C. Invoice form

1. Open `/invoices/new`; check the heading order and form landmarks.
2. Type a few letters in `Kundenname / Firmenname`, choose a customer with the
   arrow keys and `Enter`.
   - Expect the highlighted option to be announced (`aria-activedescendant`)
     and the address fields to fill in.
3. Toggle reverse charge / B2B / `Bereits bezahlt`; the appearing controls and
   their hints must be announced.
4. Submit empty.
   - Expect each required field to have its error message associated
     (`aria-describedby`); check that the invalid field gets a red border and
     label in light and dark theme.
5. Fill the invoice and save; expect the list route and a success toast that
   is not the only confirmation of the outcome.

### D. Invoice list and dialogs

1. On `/invoices`, open the row `Aktionen` menu with the keyboard.
   - Arrow keys move through menu items, `Escape` closes and returns focus to
     `Aktionen`.
2. Open `Vorschau` (or `Stornieren`).
   - Expect a dialog with an accessible name; `Escape` closes it and focus
     returns to the row `Aktionen` button.
3. Repeat for a modal with a form (storno, send e-mail): fields announce
   labels and errors; the action button reports its pending state.

## 3. Visual, zoom and reflow

- [ ] At 320 px viewport width and at 400% browser zoom the main pages
      (`/sign-in`, `/onboarding`, `/invoices`, `/invoices/new`, `/company`) do
      not scroll horizontally.
- [ ] At 200% text spacing (or a 1.4.12 bookmarklet) no text or control is
      clipped.
- [ ] Dark and light themes: text, hints, errors, disabled controls and focus
      rings remain legible.
- [ ] Windows high-contrast/forced-colors mode: borders, focus indicators and
      form fields remain distinguishable.
- [ ] Pointer targets are at least 24 × 24 CSS px (buttons, icon buttons,
      menu items).
- [ ] Errors are conveyed by border, label and text — not colour alone.
- [ ] Toasts and dialogs do not cover the only way to complete a task.

## 4. Timing and motion

- [ ] A short session shows the warning timer and the expiry dialog; controls
      remain reachable by keyboard.
- [ ] With Windows reduced-motion enabled (Settings → Accessibility → Visual
      effects → Animation effects off), loading dots/helper and modal
      animations do not play.
- [ ] Toast and notice messages stay long enough to be read; no critical
      information disappears without a user action.

## Manual record

Fill this table after a review; attach findings as issues or notes.

| Field                       | Value                                                            |
| --------------------------- | ---------------------------------------------------------------- |
| Date                        |                                                                  |
| Branch / commit             |                                                                  |
| OS / browser / NVDA version |                                                                  |
| Tester                      |                                                                  |
| Flows passed                | sign-in / onboarding / company / invoice form / list and dialogs |
| Findings                    |                                                                  |
| Sign-off                    |                                                                  |

Sign-off requires no unresolved critical or serious findings in the reviewed
flows. Automated passes apply only to the scanned routes and states; this
checklist is a focused smoke test, not proof of full conformance.
