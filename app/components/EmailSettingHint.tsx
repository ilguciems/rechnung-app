import { Info } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

export default function EmailSettingHint({ id }: { id: string }) {
  const t = useTranslations("emailSetting");

  return (
    <div className="w-full rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-gray-800 dark:border-blue-800 dark:bg-blue-900/20 dark:text-gray-200">
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-2">
        <div className="flex items-center gap-2 font-medium">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            {t.rich("disabled", {
              link: (chunks) => (
                <Link
                  href={`/organization/${id}/admin?tab=settings#mail-config`}
                  className="font-medium text-blue-700 underline underline-offset-4 transition-colors hover:text-blue-800 dark:text-blue-300 dark:hover:text-blue-200"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </div>
        <p className="max-w-2xl text-center text-xs leading-relaxed text-gray-700 dark:text-gray-300">
          {t.rich("postOnly", {
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </p>
      </div>
    </div>
  );
}
