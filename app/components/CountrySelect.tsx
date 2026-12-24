"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  type Control,
  type FieldError,
  type FieldErrors,
  type FieldValues,
  get,
  type Path,
  type PathValue,
  type UseFormSetValue,
  useWatch,
} from "react-hook-form";
import {
  COUNTRIES,
  findCountry,
  getCountryName,
  matchesCountry,
} from "@/lib/countries";
import { fieldLabelClass, insetFieldLabelClass } from "./surface";

type CountrySelectProps<T extends FieldValues> = {
  name: Path<T>;
  label: string;
  control: Control<T>;
  setValue: UseFormSetValue<T>;
  errors: FieldErrors<T>;
  bgWhite?: boolean;
  bgInset?: boolean;
  className?: string;
};

/**
 * Country picker: the input shows the German name, the form carries the ISO
 * code.
 *
 * A native select with 250 entries is a scrolling contest, so this is a
 * combobox instead — type "öst" or "at" and the list narrows. Germany stays on
 * top because it is the default for almost every invoice.
 */
export function CountrySelect<T extends FieldValues>({
  name,
  label,
  control,
  setValue,
  errors,
  bgWhite: _bgWhite = false,
  bgInset = false,
  className = "",
}: CountrySelectProps<T>) {
  const value = useWatch({ control, name }) as string | undefined;
  const [query, setQuery] = useState(() =>
    value ? getCountryName(value) : "",
  );
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [previousValue, setPreviousValue] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // The form owns the value; the text follows whenever it changes from outside
  // (reset, or a customer autocomplete filling the address).
  if (value !== previousValue) {
    setPreviousValue(value);
    setQuery(value ? getCountryName(value) : "");
  }

  const current = value ? getCountryName(value) : "";
  const typed = query === current ? "" : query;

  const options = useMemo(
    () => COUNTRIES.filter((country) => matchesCountry(country, typed)),
    [typed],
  );

  const active = Math.min(highlighted, Math.max(options.length - 1, 0));
  const errorMessage = (get(errors, name) as FieldError | undefined)?.message;

  useEffect(() => {
    if (!open || !listRef.current) return;

    const option = listRef.current.children[active] as HTMLElement | undefined;
    option?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);

    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const commit = (code: string) => {
    setValue(name, code as PathValue<T, Path<T>>, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setQuery(getCountryName(code));
    setOpen(false);
  };

  /**
   * Leaving the field accepts what was typed only when it names a country, so a
   * half-typed "Öste" never reaches the invoice as a country.
   */
  const handleBlur = () => {
    setOpen(false);

    const match = findCountry(query);

    if (match) {
      if (match.code !== value) commit(match.code);
      else setQuery(match.name);

      return;
    }

    setValue(name, "" as PathValue<T, Path<T>>, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  return (
    <div ref={containerRef} className={`grid relative ${className}`}>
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
        value={query}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={`${name}-listbox`}
        aria-autocomplete="list"
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={errorMessage ? `${name}-error` : undefined}
        aria-activedescendant={
          open && options.length > 0 ? `${name}-option-${active}` : undefined
        }
        onFocus={(event) => {
          event.target.select();
          setOpen(true);
          setHighlighted(0);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setHighlighted(0);
        }}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          // Enter confirms an IME candidate; arrows move through the IME list.
          if (event.nativeEvent.isComposing) return;

          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);

            const step = event.key === "ArrowDown" ? 1 : -1;
            setHighlighted((previous) => {
              const next = previous + step;

              if (next < 0) return options.length - 1;
              if (next >= options.length) return 0;

              return next;
            });

            return;
          }

          if (event.key === "Enter" && open && options[active]) {
            event.preventDefault();
            commit(options[active].code);

            return;
          }

          if (event.key === "Escape") {
            setOpen(false);
            setQuery(current);
          }
        }}
        className={`border p-2 rounded-lg w-full ${
          errorMessage
            ? "border-red-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 dark:border-red-400 dark:focus:border-red-400"
            : "border-gray-300 dark:border-gray-700"
        } dark:bg-gray-950 dark:text-white`}
      />

      {open && options.length > 0 && (
        <div
          id={`${name}-listbox`}
          role="listbox"
          aria-label={label}
          ref={listRef}
          className="absolute z-20 mt-11 max-h-60 w-full overflow-auto rounded-lg border border-gray-300 bg-white text-sm text-black shadow-md dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        >
          {options.map((country, index) => (
            <div
              key={country.code}
              id={`${name}-option-${index}`}
              role="option"
              aria-selected={country.code === value}
              // Focusable for assistive technology, but never a tab stop.
              tabIndex={-1}
              // Pointer down fires before blur, so the click is not lost.
              onMouseDown={(event) => {
                event.preventDefault();
                commit(country.code);
              }}
              className={`cursor-pointer border-b border-gray-200 px-3 py-2 dark:border-gray-800 ${
                index === active
                  ? "bg-blue-200 dark:bg-gray-800"
                  : "hover:bg-blue-100 dark:hover:bg-gray-900"
              }`}
            >
              {country.name}
            </div>
          ))}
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
