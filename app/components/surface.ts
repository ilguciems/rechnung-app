export const cardBaseClass =
  "rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900";

export const cardClass = `${cardBaseClass} p-4 sm:p-6`;

export const listCardClass = `${cardBaseClass} overflow-hidden`;

export const insetCardClass =
  "rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950";

export const outlineCardClass =
  "rounded-xl border border-dashed border-gray-300 p-6 text-sm text-gray-600 dark:border-gray-700 dark:text-gray-300";

// Floating labels sit half above the field border (-top-2 + 1rem line height).
// Primary cards are gray-900 in dark mode while fields are gray-950, so the
// label background is split at the border: card colour above, field colour below.
export const fieldLabelClass =
  "bg-white dark:bg-linear-to-b dark:from-gray-900 dark:from-50% dark:to-gray-950 dark:to-50%";

export const insetFieldLabelClass = "bg-white dark:bg-gray-950";
