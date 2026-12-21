"use client";

import { useQuery } from "@tanstack/react-query";
import debounce from "lodash/debounce";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useEffect, useMemo, useRef, useState } from "react";
import { ROUTES } from "@/lib/api-routes";
import {
  DEFAULT_INVOICE_TYPE_FILTER,
  INVOICE_DISPATCH_FILTERS,
  INVOICE_STATUS_FILTERS,
  INVOICE_TYPE_FILTERS,
  type InvoiceDispatchFilter,
  type InvoiceStatusFilter,
  type InvoiceTypeFilter,
  STATUSES_BY_TYPE,
} from "@/lib/invoice-filters";
import {
  INVOICE_PERIOD_FILTERS,
  type InvoicePeriodFilter,
  periodRange,
} from "@/lib/invoice-period";

/**
 * Rows per page. The list reserves space for this many rows, so a short last
 * page does not move the pagination.
 */
export const INVOICES_PER_PAGE = 5;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A crafted `from=bogus` in a shared link must not turn into an API error. */
const validDay = (value: string | null): string | null =>
  value && ISO_DAY.test(value) ? value : null;

export function useInvoicesList() {
  // The filters live in the URL: a reload, a shared link and the Back button
  // restore the same view (nuqs, adapter in app/layout.tsx).
  const [state, setState] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      type: parseAsStringLiteral(INVOICE_TYPE_FILTERS).withDefault(
        DEFAULT_INVOICE_TYPE_FILTER,
      ),
      status: parseAsStringLiteral(INVOICE_STATUS_FILTERS),
      period: parseAsStringLiteral(INVOICE_PERIOD_FILTERS),
      from: parseAsString,
      to: parseAsString,
      dispatched: parseAsStringLiteral(INVOICE_DISPATCH_FILTERS),
      page: parseAsInteger.withDefault(1),
    },
    { history: "replace" },
  );

  const type = state.type;
  // A status that does not belong to the picked document type is ignored, so a
  // hand-edited URL cannot show an empty list with a valid-looking filter.
  const status =
    state.status && STATUSES_BY_TYPE[type].includes(state.status)
      ? state.status
      : null;
  const period = state.period;
  const dispatched = state.dispatched;
  const page = Math.max(1, state.page);

  const from = period === "custom" ? validDay(state.from) : null;
  const to = period === "custom" ? validDay(state.to) : null;
  const range =
    period === "custom"
      ? { from, to }
      : period
        ? periodRange(period)
        : { from: null, to: null };

  // Typing stays local and is committed to the URL (and so to the query) once
  // the user pauses; a URL change from outside (Back, a shared link) wins over
  // anything still pending.
  const [searchInput, setSearchInput] = useState(state.q);
  const setStateRef = useRef(setState);

  useEffect(() => {
    setStateRef.current = setState;
  }, [setState]);

  const commitSearch = useMemo(
    () =>
      debounce((value: string) => {
        setStateRef.current({ q: value.trim() || null, page: 1 });
      }, 500),
    [],
  );

  useEffect(() => {
    commitSearch.cancel();
    setSearchInput(state.q);
  }, [state.q, commitSearch]);

  useEffect(() => () => commitSearch.cancel(), [commitSearch]);

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    commitSearch(value);
  };

  const setType = (next: InvoiceTypeFilter) => {
    const nextStatus =
      status && STATUSES_BY_TYPE[next].includes(status) ? status : null;

    setState({ type: next, status: nextStatus, page: 1 });
  };

  const setStatus = (next: InvoiceStatusFilter | null) =>
    setState({ status: next, page: 1 });

  const setPeriod = (next: InvoicePeriodFilter | null) => {
    if (next === "custom") {
      const initial =
        validDay(state.from) && validDay(state.to)
          ? { from: validDay(state.from), to: validDay(state.to) }
          : periodRange("this-month");

      setState({
        period: "custom",
        from: initial.from,
        to: initial.to,
        page: 1,
      });
      return;
    }

    setState({ period: next, from: null, to: null, page: 1 });
  };

  const setRange = (nextFrom: string, nextTo: string) =>
    setState({
      period: "custom",
      from: nextFrom || null,
      to: nextTo || null,
      page: 1,
    });

  const setDispatched = (next: InvoiceDispatchFilter | null) =>
    setState({ dispatched: next, page: 1 });

  const setPage = (next: number) => setState({ page: next });

  const resetFilters = () =>
    setState({
      q: null,
      type: null,
      status: null,
      period: null,
      from: null,
      to: null,
      dispatched: null,
      page: null,
    });

  const hasActiveFilters =
    state.q !== "" ||
    type !== DEFAULT_INVOICE_TYPE_FILTER ||
    state.status !== null ||
    period !== null ||
    dispatched !== null;

  const query = useQuery({
    queryKey: [
      "invoices",
      state.q,
      type,
      status,
      range.from,
      range.to,
      dispatched,
      page,
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (state.q) params.set("search", state.q);
      params.set("type", type);
      if (status) params.set("status", status);
      if (range.from) params.set("from", range.from);
      if (range.to) params.set("to", range.to);
      if (dispatched) params.set("dispatched", dispatched);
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
    searchInput,
    setSearchInput: handleSearchChange,
    typeFilter: type,
    setTypeFilter: setType,
    statusFilter: status,
    setStatusFilter: setStatus,
    periodFilter: period,
    setPeriodFilter: setPeriod,
    from,
    to,
    setRange,
    dispatchedFilter: dispatched,
    setDispatchedFilter: setDispatched,
    page,
    setPage,
    resetFilters,
    hasActiveFilters,
    query,
  };
}
