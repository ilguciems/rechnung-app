// hooks/useInvoicesList.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import debounce from "lodash/debounce";
import { useMemo, useState } from "react";
import { ROUTES } from "@/lib/api-routes";

/**
 * Rows per page. The list reserves space for this many rows, so a short last
 * page does not move the pagination.
 */
export const INVOICES_PER_PAGE = 5;

export function useInvoicesList() {
  const [search, setSearch] = useState("");
  const [isPaid, setIsPaid] = useState<string>(""); // "", "true", "false"
  const [typeFilter, setTypeFilter] = useState<string>("invoice"); // "", "invoice", "storno"
  const [page, setPage] = useState(1);

  // Debounce search; every filter change goes back to the first page.
  const debouncedSearch = useMemo(
    () =>
      debounce((val: string) => {
        setSearch(val);
        setPage(1);
      }, 500),
    [],
  );

  const updatePaidFilter = (value: string) => {
    setIsPaid(value);
    setPage(1);
  };

  const updateTypeFilter = (value: string) => {
    setTypeFilter(value);
    setPage(1);
  };

  const query = useQuery({
    queryKey: ["invoices", search, isPaid, typeFilter, page],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (isPaid) params.set("isPaid", isPaid);
      if (typeFilter) params.set("type", typeFilter);
      params.set("page", String(page));
      params.set("pageSize", INVOICES_PER_PAGE.toString());

      const res = await fetch(ROUTES.INVOICES_SEARCH(params));
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Laden");
      }

      return res.json();
    },
    // Keeps the current page on screen while the next one loads, so the list
    // does not collapse into skeletons on every page change.
    placeholderData: (prev) => prev,
  });

  return {
    search,
    setSearchDebounced: debouncedSearch,
    isPaid,
    setIsPaid: updatePaidFilter,
    typeFilter,
    setTypeFilter: updateTypeFilter,
    page,
    setPage,
    query,
  };
}
