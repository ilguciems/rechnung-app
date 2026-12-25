"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { redirect, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Button, Input } from "@/app/components";
import { resetPassword } from "@/lib/auth-client";
import { type ResetPasswordType, resetPasswordSchema } from "@/lib/zod-schema";

export default function ResetPasswordForm() {
  const t = useTranslations("auth.resetPassword");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") as string;
  const inviteToken = searchParams.get("inviteToken");
  const isWelcome = searchParams.get("welcome") === "true";
  const { register, handleSubmit, formState, reset } =
    useForm<ResetPasswordType>({
      resolver: zodResolver(resetPasswordSchema),
      defaultValues: {
        password: "",
        confirmPassword: "",
      },
    });

  async function onSubmit(values: ResetPasswordType) {
    const { password } = values;
    await resetPassword(
      {
        newPassword: password,
        token,
      },
      {
        onRequest: () => {
          setLoading(true);
        },
        onSuccess: () => {
          reset();
          setLoading(false);
          router.push(
            inviteToken
              ? `/organization/invite?token=${inviteToken}`
              : "/sign-in",
          );
          toast.success(
            isWelcome ? t("toastSuccessWelcome") : t("toastSuccessReset"),
          );
        },
        onError: (ctx) => {
          const message = ctx.error?.message ?? "Unknown error";
          toast.error(t("toastError", { message }));
          setLoading(false);
        },
      },
    );
  }

  if (!token) redirect("/");
  return (
    <form onSubmit={handleSubmit(onSubmit)} aria-busy={loading}>
      <div className="flex flex-row flex-wrap gap-4 items-start justify-center">
        <div className="w-[320px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <div className="p-6 flex flex-col gap-4">
            <div className="mb-2">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-6">
                {isWelcome ? t("welcome.title") : t("reset.title")}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                {isWelcome ? t("welcome.subtitle") : t("reset.subtitle")}
              </p>
            </div>
            <Input
              type="password"
              name="password"
              label={t("passwordLabel")}
              register={register}
              errors={formState.errors}
              bgWhite
              disabled={loading}
            />
            <Input
              type="password"
              name="confirmPassword"
              label={t("confirmPasswordLabel")}
              register={register}
              errors={formState.errors}
              bgWhite
              disabled={loading}
            />
          </div>
          <div className="px-6 pb-6 pt-0">
            <div className="flex flex-col gap-4 w-full">
              <Button
                type="submit"
                loading={loading}
                variant="primary"
                fullWidth
              >
                {isWelcome ? t("submitWelcome") : t("submitReset")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
