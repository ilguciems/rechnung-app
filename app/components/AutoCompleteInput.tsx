"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  type Control,
  type FieldError,
  type FieldErrors,
  type FieldValues,
  get,
  type Path,
  type PathValue,
  type UseFormRegister,
  type UseFormSetValue,
  useWatch,
} from "react-hook-form";
import { fieldLabelClass, insetFieldLabelClass } from "./surface";

type AutoCompleteInputProps<T extends FieldValues, K> = {
  name: Path<T>;
  label: string;
  fetchUrl: string;
  register: UseFormRegister<T>;
  setValue: UseFormSetValue<T>;
  errors: FieldErrors<T>;
  placeholder?: string;
  onSelect: (item: K) => void;
  displayKey?: keyof K;
  bgWhite?: boolean;
  bgInset?: boolean;
  control: Control<T>;
  className?: string;
};

export default function AutoCompleteInput<
  T extends FieldValues,
  K extends Record<string, unknown>,
>({
  name,
  label,
  fetchUrl,
  register,
  setValue,
  errors,
  placeholder,
  onSelect,
  displayKey,
  control,
  bgWhite: _bgWhite = false,
  bgInset = false,
  className = "",
}: AutoCompleteInputProps<T, K>) {
  const watchedValue = useWatch({ control, name });
  const [query, setQuery] = useState(watchedValue ?? "");
  const [prevWatchedValue, setPrevWatchedValue] = useState(watchedValue);
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // The form owns the value, but only clearing it (reset) has to reach the
  // local draft; typing must not be overwritten. Adjusting during render keeps
  // the field in sync without an extra pass.
  if (watchedValue !== prevWatchedValue) {
    setPrevWatchedValue(watchedValue);
    if (!watchedValue) setQuery("");
  }

  const errorMessage = (get(errors, name) as FieldError | undefined)?.message;

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 600);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const { data: results = [] } = useQuery({
    queryKey: ["autocomplete", fetchUrl, debouncedQuery],
    queryFn: async () => {
      const res = await fetch(
        `${fetchUrl}&search=${encodeURIComponent(debouncedQuery)}`,
      );
      if (!res.ok) throw new Error("Fehler beim Laden der Daten");
      return res.json() as Promise<K[]>;
    },
    enabled: debouncedQuery.trim().length > 2,
    staleTime: 60 * 1000,
  });

  const highlightedIndex =
    highlightIndex < 0 ? -1 : Math.min(highlightIndex, results.length - 1);

  useEffect(() => {
    if (!open) return;
    if (highlightedIndex < 0 || !listRef.current) return;

    const el = listRef.current.children[highlightedIndex] as
      | HTMLElement
      | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, open]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (item: K) => {
    const value = displayKey ? String(item[displayKey]) : String(item);
    setValue(name, value as PathValue<T, Path<T>>, {
      shouldValidate: true,
      shouldDirty: true,
    });
    onSelect(item);
    setQuery(value);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`grid relative ${className ?? ""}`}>
      <label
        htmlFor={name}
        className={`absolute -top-2 left-2 z-10 px-2 text-xs ${
          bgInset ? insetFieldLabelClass : fieldLabelClass
        } ${
          errorMessage
            ? "text-red-700 dark:text-red-400"
            : "text-gray-700 dark:text-white"
        }`}
      >
        {label}
      </label>

      <input
        id={name}
        {...register(name)}
        placeholder={placeholder}
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          // Enter confirms an IME candidate; arrows move through the IME list.
          if (e.nativeEvent.isComposing) return;

          if (!open || results.length === 0) return;

          if (e.key === "Tab") {
            setOpen(false);

            return;
          }

          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightIndex((prev) =>
              prev < results.length - 1 ? prev + 1 : 0,
            );
          }

          if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightIndex((prev) =>
              prev > 0 ? prev - 1 : results.length - 1,
            );
          }

          if (e.key === "Enter" && highlightedIndex >= 0) {
            e.preventDefault();
            handleSelect(results[highlightedIndex]);
          }

          if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        onFocus={() => query && setOpen(true)}
        className={`border p-2 rounded-lg w-full ${
          errorMessage
            ? "border-red-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 dark:border-red-400 dark:focus:border-red-400"
            : "border-gray-300 dark:border-gray-700"
        } dark:bg-gray-950 dark:text-white dark:placeholder:text-gray-500`}
        aria-autocomplete="list"
        aria-controls={`${name}-listbox`}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={errorMessage ? `${name}-error` : undefined}
        aria-activedescendant={
          open && highlightedIndex >= 0
            ? `${name}-option-${highlightedIndex}`
            : undefined
        }
      />

      {open && results.length > 0 && (
        <div
          id={`${name}-listbox`}
          role="listbox"
          ref={listRef}
          className="absolute z-20 mt-11 w-full overflow-auto rounded-lg border border-gray-300 bg-white text-sm text-black shadow-md max-h-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        >
          {results.map((item, index) => {
            const { id, ...rest } = item;
            return (
              <div
                key={String(id)}
                id={`${name}-option-${index}`}
                role="option"
                aria-selected={highlightedIndex === index}
                tabIndex={-1}
                onClick={() => handleSelect(item)}
                onKeyDown={(e) => e.key === "Enter" && handleSelect(item)}
                className={`px-3 py-2 cursor-pointer border-b border-gray-200 dark:border-gray-800 ${
                  highlightedIndex === index
                    ? "bg-blue-200 dark:bg-gray-800"
                    : "hover:bg-blue-100 dark:hover:bg-gray-900"
                }`}
              >
                {displayKey === "customerName"
                  ? Object.values(rest).filter(Boolean).join(", ")
                  : displayKey === "description"
                    ? String(item[displayKey])
                    : JSON.stringify(item)}
              </div>
            );
          })}
        </div>
      )}
      <p
        id={`${name}-error`}
        className="h-4 text-xs text-red-700 dark:text-red-400 mt-1"
      >
        {errorMessage ?? ""}
      </p>
    </div>
  );
}
