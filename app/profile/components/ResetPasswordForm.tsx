"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "react-hot-toast";
import { Button, Input } from "@/app/components";
import { cardClass } from "@/app/components/surface";
import { changePassword } from "@/lib/auth-client";
import {
  type ChangePasswordType,
  changePasswordSchema,
} from "@/lib/zod-schema";

export default function ResetPasswordForm() {
  const t = useTranslations("profile.changePassword");
  const [isLoading, setIsLoading] = useState(false);
  const { register, handleSubmit, formState, reset } =
    useForm<ChangePasswordType>({
      resolver: zodResolver(changePasswordSchema),
      defaultValues: {
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      },
    });

  async function handleChangePassword(values: ChangePasswordType) {
    setIsLoading(true);
    try {
      await changePassword(
        {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
          revokeOtherSessions: true,
        },
        {
          onSuccess: () => {
            toast.success(t("success"));
            reset();
          },
          onError: (ctx) => {
            toast.error(ctx.error.message || t("error"));
          },
        },
      );
    } catch {
      toast.error(t("error"));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <section aria-labelledby="change-password-heading" className={cardClass}>
      <div className="grid grid-cols-1 gap-6 max-w-md mx-auto">
        <h2
          id="change-password-heading"
          className="text-2xl font-semibold text-gray-900 dark:text-white"
        >
          {t("title")}
        </h2>
        <form
          onSubmit={handleSubmit(handleChangePassword)}
          aria-busy={isLoading || undefined}
        >
          <Input
            label={t("currentPassword")}
            className="mb-4"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            register={register}
            errors={formState.errors}
            disabled={isLoading}
          />
          <Input
            label={t("newPassword")}
            className="mb-4"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            register={register}
            errors={formState.errors}
            disabled={isLoading}
          />
          <Input
            label={t("confirmNewPassword")}
            className="mb-4"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            register={register}
            errors={formState.errors}
            disabled={isLoading}
          />
          <Button type="submit" variant="primary" fullWidth loading={isLoading}>
            {t("submit")}
          </Button>
        </form>
      </div>
    </section>
  );
}
