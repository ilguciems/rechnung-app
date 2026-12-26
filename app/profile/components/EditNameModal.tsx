"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "react-hot-toast";
import { Button, Input, Modal } from "@/app/components";
import { updateUser } from "@/lib/auth-client";
import { type UpdateNameType, updateNameSchema } from "@/lib/zod-schema";

/** Edit control for the account name; opens a dialog on click. */
export default function EditNameModal({ name }: { name: string }) {
  const t = useTranslations("profile.editName");
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { register, handleSubmit, formState, reset } = useForm<UpdateNameType>({
    resolver: zodResolver(updateNameSchema),
    defaultValues: { name },
  });

  const close = () => {
    if (isSaving) return;

    reset({ name });
    setIsOpen(false);
  };

  const onSubmit = async (values: UpdateNameType) => {
    setIsSaving(true);
    try {
      await updateUser(
        { name: values.name },
        {
          onSuccess: () => {
            toast.success(t("success"));
            setIsOpen(false);
            router.refresh();
          },
          onError: (ctx) => {
            toast.error(ctx.error.message || t("error"));
          },
        },
      );
    } catch {
      toast.error(t("error"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setIsOpen(true)}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
        {t("button")}
      </Button>
      {isOpen && (
        <Modal
          title={t("title")}
          closeLabel={t("close")}
          onClose={close}
          closeDisabled={isSaving}
          size="sm"
          footer={
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={close}
                disabled={isSaving}
              >
                {t("cancel")}
              </Button>
              <Button
                type="submit"
                form="edit-name-form"
                variant="primary"
                loading={isSaving}
              >
                {t("save")}
              </Button>
            </>
          }
        >
          <form
            id="edit-name-form"
            onSubmit={handleSubmit(onSubmit)}
            aria-busy={isSaving || undefined}
          >
            <Input
              label={t("name")}
              name="name"
              type="text"
              autoComplete="name"
              register={register}
              errors={formState.errors}
              disabled={isSaving}
            />
          </form>
        </Modal>
      )}
    </>
  );
}
