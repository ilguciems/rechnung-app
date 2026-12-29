"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import {
  type FieldError,
  type FieldErrors,
  type FieldValues,
  get,
  type Path,
  type PathValue,
  type UseFormRegister,
  type UseFormSetValue,
} from "react-hook-form";
import { formatIbanInput } from "@/lib/iban-utils";
import { formatPhone } from "@/lib/phone-utils";
import { fieldLabelClass, insetFieldLabelClass } from "./surface";

type InputProps<T extends FieldValues> = {
  name: Path<T>;
  /** Overrides the element id so fields in dialogs don't collide with hidden tabs. */
  id?: string;
  label: string;
  className?: string;
  bgWhite?: boolean;
  /** Places the floating label on an inset card (dark:bg-gray-950). */
  bgInset?: boolean;
  /** Overrides the label surface when the field sits on a modal body. */
  labelBg?: string;
  register: UseFormRegister<T>;
  setValue?: UseFormSetValue<T>;
  errors: FieldErrors<T>;
  /** Shown in the message slot under the field while there is no error. */
  hint?: string;
  /**
   * Replaces the error taken from the form state. An empty string clears it,
   * for fields whose check depends on another field and is done while typing.
   */
  errorMessage?: string;
  /**
   * Fields whose validation depends on this one. A resolver only re-checks the
   * field that changed, so without this a cross-field error would stay until
   * the next submit.
   */
  deps?: Path<T>[];
  type?: "text" | "email" | "iban" | "number" | "password" | "phone" | "date";
  placeholder?: string;
  step?: string;
  /** Passed to the native input so password managers and autofill use it. */
  autoComplete?: string;
  disabled?: boolean;
  inputMode?:
    | "text"
    | "email"
    | "search"
    | "tel"
    | "url"
    | "none"
    | "numeric"
    | "decimal"
    | undefined;
};

export default function Input<T extends FieldValues>({
  name,
  id,
  label,
  className,
  register,
  setValue,
  errors,
  hint,
  errorMessage: errorOverride,
  deps,
  type = "text",
  placeholder,
  inputMode = "text",
  step = undefined,
  disabled = false,
  bgWhite: _bgWhite = false,
  bgInset = false,
  labelBg,
  ...props
}: InputProps<T>) {
  const [showPassword, setShowPassword] = useState(false);
  const errorMessage =
    errorOverride ?? (get(errors, name) as FieldError | undefined)?.message;
  const fieldId = id ?? name;
  const messageId = `${fieldId}-message`;

  const { onChange, onBlur, ...rest } = register(name, {
    valueAsNumber: type === "number" || inputMode === "decimal",
    deps,
  });

  const isPassword = type === "password";
  const inputType = isPassword
    ? showPassword
      ? "text"
      : "password"
    : type === "iban" || type === "phone"
      ? "text"
      : type;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (type === "iban" && setValue) {
      const formatted = formatIbanInput(value);
      setValue(name, formatted as PathValue<T, Path<T>>, {
        shouldValidate: true,
        shouldDirty: true,
      });
      return;
    }
    onChange(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const value = e.target.value;

    if (type === "phone" && setValue) {
      if (value.trim() !== "") {
        const formatted = formatPhone(value);
        setValue(name, formatted as PathValue<T, Path<T>>, {
          shouldValidate: true,
          shouldDirty: true,
        });
      }
      return;
    }
    onBlur(e);
  };

  return (
    <div className={`grid content-start relative ${className ?? ""}`}>
      <label
        htmlFor={fieldId}
        className={`absolute -top-2 left-2 z-10 px-2 text-xs ${
          labelBg ?? (bgInset ? insetFieldLabelClass : fieldLabelClass)
        } ${
          errorMessage
            ? "text-red-700 dark:text-red-400"
            : "text-gray-700 dark:text-white"
        }`}
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={fieldId}
          type={inputType}
          placeholder={placeholder}
          {...rest}
          {...props}
          inputMode={inputMode}
          step={step}
          disabled={disabled}
          onChange={handleChange}
          onBlur={handleBlur}
          aria-invalid={errorMessage ? true : undefined}
          aria-describedby={errorMessage || hint ? messageId : undefined}
          className={`border p-2 rounded-lg w-full disabled:cursor-not-allowed disabled:opacity-60 
          ${
            errorMessage
              ? "border-red-500 outline-red-600 dark:border-red-400 dark:outline-red-400"
              : "border-gray-300 dark:border-gray-700"
          }
          ${isPassword ? "pr-10" : ""}
          ${type === "date" ? "dark:scheme-dark" : ""}
          dark:bg-gray-950 dark:text-white dark:placeholder:text-gray-500
          `}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            disabled={disabled}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full text-gray-500 hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-400 dark:hover:text-gray-200"
            aria-label={
              showPassword ? "Passwort verbergen" : "Passwort anzeigen"
            }
          >
            {showPassword ? (
              <EyeOff size={18} strokeWidth={2.5} />
            ) : (
              <Eye size={18} strokeWidth={2.5} />
            )}
          </button>
        )}
      </div>
      <p
        id={messageId}
        className={`min-h-4 text-xs mt-1 ${
          errorMessage
            ? "text-red-700 dark:text-red-400"
            : "text-gray-600 dark:text-gray-400"
        }`}
      >
        {errorMessage || hint || ""}
      </p>
    </div>
  );
}
