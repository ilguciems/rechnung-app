export const dotts = "...";

const getPages = (length: number, inc: number = 1) =>
  Array.from({ length }, (_, i) => i + inc);

/** Pages that fit without an ellipsis. */
const MAX_PLAIN_PAGES = 7;

/**
 * Slots for the admin pagination. Up to seven pages every number is shown;
 * beyond that the row always has exactly seven slots, so it keeps its width
 * while paging — a varying count visibly shifts the centred row.
 *
 * -> 1 2 3 4 5 ... 10   (first pages)
 * -> 1 ... 4 5 6 ... 10 (middle)
 * -> 1 ... 6 7 8 9 10   (last pages)
 */
export const getPaginationSlots = (currentPage: number, totalPages: number) => {
  if (totalPages <= MAX_PLAIN_PAGES) {
    return getPages(totalPages);
  }

  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, dotts, totalPages];
  }

  if (currentPage >= totalPages - 3) {
    return [1, dotts, ...getPages(5, totalPages - 4)];
  }

  return [
    1,
    dotts,
    currentPage - 1,
    currentPage,
    currentPage + 1,
    dotts,
    totalPages,
  ];
};
