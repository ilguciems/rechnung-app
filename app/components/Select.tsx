"use client";

import type { SelectHTMLAttributes } from "react";
import { fieldLabelClass } from "./surface";

export type SelectOption = {
  label: string;
  value: string | number;
};

type SelectProps = {
  id: string;
  label: string;
  options: SelectOption[];
  className?: string;
  labelBg?: string;
  errorMessage?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "className">;

/**
 * Select with the floating label used across the forms. `labelBg` has to match
 * the surface behind the field, because the label is cut out of the border.
 */
export function Select({
  id,
  label,
  options,
  className = "",
  labelBg = fieldLabelClass,
  errorMessage,
  ...props
}: SelectProps) {
  return (
    // `content-start` keeps the select at its own height when a grid row is
    // stretched by a taller neighbour (a two-line hint next to it).
    <div className={`grid relative content-start ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className={`text-xs px-2 absolute -top-2 left-2 z-10 ${labelBg} ${
            errorMessage
              ? "text-red-700 dark:text-red-400"
              : "text-gray-700 dark:text-white"
          }`}
        >
          {label}
        </label>
      )}

      <select
        id={id}
        {...props}
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={errorMessage ? `${id}-error` : undefined}
        className={`border p-2 rounded-lg w-full ${
          errorMessage
            ? "border-red-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 dark:border-red-400 dark:focus:border-red-400"
            : "border-gray-300 dark:border-gray-700"
        } dark:bg-gray-950 dark:text-white`}
      >
        {options.map((opt) => (
          <option
            className="bg-white text-gray-800 dark:bg-gray-900 dark:text-gray-200"
            key={opt.value}
            value={opt.value}
          >
            {opt.label}
          </option>
        ))}
      </select>

      {errorMessage !== undefined && (
        <p
          id={`${id}-error`}
          className="h-4 text-xs text-red-700 dark:text-red-400 mt-1"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
