"use client";

import type { InputHTMLAttributes } from "react";
import { fieldLabelClass } from "./surface";

type TextFieldProps = {
  id: string;
  label: string;
  className?: string;
  labelBg?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className">;

/**
 * A single input with the floating label of `Select` and the same border and
 * surface colours, for fields that do not belong to a react-hook-form form
 * (list filters, search boxes).
 */
export function TextField({
  id,
  label,
  className = "",
  labelBg = fieldLabelClass,
  ...props
}: TextFieldProps) {
  return (
    <div className={`grid relative content-start ${className}`}>
      <label
        htmlFor={id}
        className={`text-xs text-gray-700 px-2 absolute -top-2 left-2 z-10 dark:text-white ${labelBg}`}
      >
        {label}
      </label>
      <input
        id={id}
        {...props}
        className="w-full rounded-lg border border-gray-300 p-2 dark:border-gray-700 dark:bg-gray-950 dark:text-white dark:placeholder:text-gray-500"
      />
    </div>
  );
}
