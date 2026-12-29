"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Button, Input } from "@/app/components";
import { cardClass } from "@/app/components/surface";
import { useOrganizationName, useUpdateOrganizationName } from "@/hooks";
import {
  type OrganizationNameType,
  organizationNameSchema,
} from "@/lib/zod-schema";

export default function NameForm() {
  const t = useTranslations("organization.nameForm");
  const { data: organization } = useOrganizationName();
  const { register, handleSubmit, formState, reset } =
    useForm<OrganizationNameType>({
      resolver: zodResolver(organizationNameSchema),
      defaultValues: {
        name: organization?.name || "",
      },
    });

  useEffect(() => {
    if (organization)
      reset({
        name: organization.name,
      });
  }, [reset, organization]);

  const updateName = useUpdateOrganizationName();

  const onSubmit = (data: OrganizationNameType) => {
    updateName.mutate(data);
  };

  return (
    <section className={cardClass}>
      <div className="grid grid-cols-1 gap-6 max-w-md mx-auto">
        <h3 className="text-lg font-semibold">{t("title")}</h3>
        <form onSubmit={handleSubmit(onSubmit)}>
          <Input
            label={t("name")}
            className="mb-4"
            name="name"
            type="text"
            register={register}
            errors={formState.errors}
            bgWhite
          />
          <Button
            type="submit"
            variant="primary"
            fullWidth
            disabled={updateName.isPending}
          >
            {updateName.isPending ? t("saving") : t("save")}
          </Button>
        </form>
      </div>
    </section>
  );
}
