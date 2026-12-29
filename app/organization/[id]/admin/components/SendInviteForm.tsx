"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { Button, Input, SelectField } from "@/app/components";
import { cardClass } from "@/app/components/surface";
import { useSendInvite } from "@/hooks";
import { type SendInviteType, sendInviteSchema } from "@/lib/zod-schema";

export default function SendInviteForm() {
  const t = useTranslations("organization.invitations");
  const { register, handleSubmit, formState, reset } = useForm<SendInviteType>({
    resolver: zodResolver(sendInviteSchema),
    defaultValues: {
      email: "",
      role: "member",
    },
  });

  const roleOptions = useMemo(
    () => [
      { value: "member", label: t("memberRole") },
      { value: "admin", label: t("adminRole") },
    ],
    [t],
  );

  const createInvoice = useSendInvite(() => reset());

  const onSubmit = (data: SendInviteType) => {
    createInvoice.mutate(data);
  };

  return (
    <section className={cardClass}>
      <div className="grid grid-cols-1 gap-6 max-w-md mx-auto">
        <h3 className="text-lg font-semibold">{t("send")}</h3>
        <form onSubmit={handleSubmit(onSubmit)}>
          <Input
            label={t("email")}
            className="mb-4"
            name="email"
            type="email"
            register={register}
            errors={formState.errors}
            bgWhite
          />
          <SelectField
            label={t("role")}
            className="mb-4"
            name="role"
            register={register}
            errors={formState.errors}
            bgWhite
            options={roleOptions}
          />
          <Button
            type="submit"
            variant="primary"
            fullWidth
            disabled={createInvoice.isPending}
          >
            {createInvoice.isPending ? t("sending") : t("send")}
          </Button>
        </form>
      </div>
    </section>
  );
}
