"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { useCompanyLogo } from "@/hooks";
import { type UploadData, uploadSchema } from "@/lib/zod-schema";
import { Button } from "../Button";
import { Skeleton } from "../Skeleton";
import { insetCardClass } from "../surface";
import ImageWithFallback from "./ImageWithFallback";
import { useUpload } from "./useUpload";

export default function UploadLogoSection({
  onUploaded,
}: {
  /** Lets the caller leave the logo page as soon as the upload succeeded. */
  onUploaded?: () => void;
} = {}) {
  const t = useTranslations("uploadLogo");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UploadData>({
    resolver: zodResolver(uploadSchema),
  });

  const { data: logo, isLoading } = useCompanyLogo();

  // The API versions the URL, so a re-upload arrives as a different src.
  const logoUrl = logo?.logoUrl ?? "/assets/noimage.png";

  const { mutate: upload, isPending } = useUpload();

  const onSubmit = (data: UploadData) => {
    upload(data.file[0], {
      onSuccess: () => {
        toast.success(t("uploadSuccess"));
        onUploaded?.();
      },
      onError: () => toast.error(t("uploadError")),
    });
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start gap-6">
        <div className="flex flex-col items-center sm:w-60 w-full">
          <div
            className={`${insetCardClass} flex h-28 w-full items-center justify-center overflow-hidden p-3 sm:w-60`}
          >
            {isLoading ? (
              <Skeleton className="h-16 w-32" />
            ) : (
              <ImageWithFallback
                key={logoUrl}
                src={logoUrl}
                fallBackSrc="/assets/noimage.png"
                height={0}
                alt="Logo"
                className="object-contain h-50 w-50"
              />
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
            {t("currentLogo")}
          </p>
        </div>
        <div className="flex flex-col w-full">
          <label
            htmlFor="file"
            className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1 cursor-pointer"
          >
            {t("uploadNew")}
          </label>

          <input
            {...register("file")}
            id="file"
            type="file"
            accept="image/png"
            className="w-full cursor-pointer rounded-lg border border-gray-300 bg-white p-2 text-sm file:mr-3 file:rounded-lg file:border file:border-gray-300 file:bg-gray-100 file:px-3 file:py-1 file:text-gray-700 dark:border-gray-700 dark:bg-gray-950 dark:file:border-gray-600 dark:file:bg-gray-800 dark:file:text-gray-100"
          />
          {errors.file?.message && (
            <p className="mt-1 text-xs font-medium text-red-700 dark:text-red-400">
              {errors.file.message as string}
            </p>
          )}
          <Button type="submit" fullWidth loading={isPending} className="mt-3">
            {t("upload")}
          </Button>
        </div>
      </div>
    </form>
  );
}
