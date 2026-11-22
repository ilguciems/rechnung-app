"use client";

import type { FieldErrors, UseFormRegister } from "react-hook-form";
import type { EmailFormValues } from "@/hooks";

type Props = {
  register: UseFormRegister<EmailFormValues>;
  errors: FieldErrors<EmailFormValues>;
};

const labelClass =
  "block text-[11px] font-bold text-slate-600 dark:text-gray-300 mb-1.5 ml-1";
const errorClass = "text-[10px] text-red-500 mt-1 -mb-4.5";

const fieldClass = (hasError: boolean) =>
  `w-full px-4 py-2 bg-slate-50 dark:bg-gray-900 border rounded-xl text-sm outline-none transition-all ${
    hasError
      ? "border-red-500 focus:ring-red-200"
      : "border-slate-200 focus:ring-black"
  }`;

export function EmailFields({ register, errors }: Props) {
  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div>
        <label htmlFor="to" className={labelClass}>
          Empfänger E-Mail
        </label>
        <input {...register("to")} className={fieldClass(!!errors.to)} />
        {errors.to && <p className={errorClass}>{errors.to.message}</p>}
      </div>

      <div>
        <label htmlFor="subject" className={labelClass}>
          Betreff
        </label>
        <input
          {...register("subject")}
          className={fieldClass(!!errors.subject)}
        />
        {errors.subject && (
          <p className={errorClass}>{errors.subject.message}</p>
        )}
      </div>

      <div>
        <label htmlFor="message" className={labelClass}>
          Nachricht
        </label>
        <textarea
          {...register("message")}
          rows={4}
          className={`${fieldClass(!!errors.message)} resize-none`}
        />
        {errors.message && (
          <p className={errorClass}>{errors.message.message}</p>
        )}
      </div>
    </div>
  );
}
