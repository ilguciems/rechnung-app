"use client";

import type { FieldErrors, UseFormRegister } from "react-hook-form";
import type { EmailFormValues } from "@/hooks";

type Props = {
  register: UseFormRegister<EmailFormValues>;
  errors: FieldErrors<EmailFormValues>;
};

const labelClass = (hasError: boolean) =>
  `block text-[11px] font-bold mb-1.5 ml-1 ${
    hasError
      ? "text-red-700 dark:text-red-400"
      : "text-slate-600 dark:text-gray-300"
  }`;
const errorClass = "text-[10px] text-red-700 dark:text-red-400 mt-1 -mb-4.5";

const fieldClass = (hasError: boolean) =>
  `w-full px-4 py-2 bg-slate-50 dark:bg-gray-900 border rounded-xl text-sm outline-none transition-all ${
    hasError
      ? "border-red-500 focus:ring-2 focus:ring-red-500 dark:border-red-400"
      : "border-slate-200 focus:ring-black dark:border-gray-700 dark:focus:ring-white"
  }`;

export function EmailFields({ register, errors }: Props) {
  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div>
        <label htmlFor="to" className={labelClass(!!errors.to)}>
          Empfänger E-Mail
        </label>
        <input
          id="to"
          {...register("to")}
          aria-invalid={errors.to ? true : undefined}
          aria-describedby={errors.to ? "to-error" : undefined}
          className={fieldClass(!!errors.to)}
        />
        {errors.to && (
          <p id="to-error" className={errorClass}>
            {errors.to.message}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="subject" className={labelClass(!!errors.subject)}>
          Betreff
        </label>
        <input
          id="subject"
          {...register("subject")}
          aria-invalid={errors.subject ? true : undefined}
          aria-describedby={errors.subject ? "subject-error" : undefined}
          className={fieldClass(!!errors.subject)}
        />
        {errors.subject && (
          <p id="subject-error" className={errorClass}>
            {errors.subject.message}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="message" className={labelClass(!!errors.message)}>
          Nachricht
        </label>
        <textarea
          id="message"
          {...register("message")}
          rows={4}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? "message-error" : undefined}
          className={`${fieldClass(!!errors.message)} resize-none`}
        />
        {errors.message && (
          <p id="message-error" className={errorClass}>
            {errors.message.message}
          </p>
        )}
      </div>
    </div>
  );
}
