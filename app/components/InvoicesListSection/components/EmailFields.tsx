"use client";

import { useTranslations } from "next-intl";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import type { EmailFormValues } from "@/hooks";

type Props = {
  register: UseFormRegister<EmailFormValues>;
  errors: FieldErrors<EmailFormValues>;
};

const labelClass = (hasError: boolean) =>
  `block text-xs font-medium mb-1.5 ml-1 ${
    hasError
      ? "text-red-700 dark:text-red-400"
      : "text-gray-700 dark:text-gray-200"
  }`;
const errorClass = "text-xs text-red-700 dark:text-red-400 mt-1";

const fieldClass = (hasError: boolean) =>
  `w-full px-3.5 py-2 bg-gray-50 dark:bg-gray-900 border rounded-lg text-sm outline-none transition-all ${
    hasError
      ? "border-red-500 focus:ring-2 focus:ring-red-500 dark:border-red-400"
      : "border-gray-300 focus:ring-2 focus:ring-blue-600 dark:border-gray-700 dark:focus:ring-blue-400"
  }`;

export function EmailFields({ register, errors }: Props) {
  const t = useTranslations("invoicesList.sendEmail");

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div>
        <label htmlFor="to" className={labelClass(!!errors.to)}>
          {t("to")}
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
          {t("subject")}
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
          {t("message")}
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
