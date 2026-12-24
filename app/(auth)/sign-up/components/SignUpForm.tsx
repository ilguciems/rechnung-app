"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Button, Input, LinkButton, Output } from "@/app/components";
import { signUp } from "@/lib/auth-client";
import { safeDecodeURIComponent } from "@/lib/safe-decode";
import { type SignUpType, signUpSchema } from "@/lib/zod-schema";

export default function SignUpForm() {
  const t = useTranslations("auth.signUp");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const email = searchParams.get("email");

  const { register, handleSubmit, formState, reset } = useForm<SignUpType>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      name: "",
      email: token ? safeDecodeURIComponent(email) : "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: SignUpType) {
    const { name, email, password } = values;
    await signUp.email(
      {
        name,
        email,
        password,
        callbackURL: token
          ? `/organization/invite/?token=${token}`
          : "/sign-in",
      },
      {
        onRequest: () => {
          setLoading(true);
        },
        onSuccess: () => {
          router.push(`/verify-email?email=${encodeURIComponent(email)}`);
          toast.success(t("accountCreated"));
        },
        onCallback: () => {
          reset();
          setLoading(false);
        },
        onError: (ctx) => {
          setLoading(false);
          toast.error(ctx.error.message);
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} aria-busy={loading}>
      <div className="flex flex-row flex-wrap gap-4 items-start justify-center">
        <div className="w-[320px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <div className="p-6 flex flex-col gap-4">
            <div className="mb-2">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-6">
                {t("title")}
              </h3>
              {token ? (
                <p className="text-sm text-gray-500 dark:text-gray-300 mt-1 bg-red-100 dark:bg-red-950/50 p-2 rounded">
                  {t("invitationMessage")}
                </p>
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  {t("subtitle")}
                </p>
              )}
            </div>
            <Input
              name="name"
              label={t("name")}
              register={register}
              errors={formState.errors}
              bgWhite
              disabled={loading}
            />
            {token ? (
              <Output
                name="email"
                label={t("email")}
                register={register}
                errors={formState.errors}
                bgWhite
              />
            ) : (
              <Input
                name="email"
                label={t("email")}
                register={register}
                errors={formState.errors}
                bgWhite
                disabled={loading}
              />
            )}

            <Input
              name="password"
              label={t("password")}
              register={register}
              errors={formState.errors}
              type="password"
              bgWhite
              disabled={loading}
            />

            <Input
              name="confirmPassword"
              label={t("confirmPassword")}
              register={register}
              errors={formState.errors}
              type="password"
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
                {t("submit")}
              </Button>
              {!token && (
                <>
                  <hr className="w-full border-t-2 border-gray-200 dark:border-gray-800" />
                  <LinkButton
                    href="/sign-in"
                    variant="secondary"
                    fullWidth
                    disabled={loading}
                  >
                    {t("hasAccount")}
                  </LinkButton>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
