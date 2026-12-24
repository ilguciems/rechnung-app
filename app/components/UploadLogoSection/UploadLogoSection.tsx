"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { useCompanyLogo } from "@/hooks";
import { type UploadData, uploadSchema } from "@/lib/zod-schema";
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
          <div className="sm:w-60 w-full h-28 rounded border border-gray-300 bg-white dark:bg-gray-800 flex items-center justify-center overflow-hidden shadow-sm">
            {!isLoading && (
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
            className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-1"
          >
            {t("uploadNew")}
          </label>

          <input
            {...register("file")}
            id="file"
            type="file"
            accept="image/png"
            className="
          border border-gray-300 
          p-2 rounded-md bg-white dark:bg-gray-800
          text-sm
          file:mr-3 file:py-1 file:px-3
          file:border file:border-gray-300
          file:bg-gray-100 dark:file:bg-gray-700 file:text-gray-700 dark:file:text-gray-100
          cursor-pointer 
        "
          />
          {errors.file?.message && (
            <p className="text-red-600 text-xs mt-1 font-medium">
              {errors.file.message as string}
            </p>
          )}
          <button
            type="submit"
            disabled={isPending}
            className="
          mt-3
          bg-blue-600 hover:bg-blue-700
          text-white
          py-2 rounded-md
          text-sm font-medium
          transition
          disabled:bg-blue-300 disabled:cursor-not-allowed
        "
          >
            {isPending ? t("uploading") : t("upload")}
          </button>
        </div>
      </div>
    </form>
  );
}
