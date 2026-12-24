import { useTranslations } from "next-intl";
import { useEffect } from "react";

export default function PdfLoadingModal({ isLoading }: { isLoading: boolean }) {
  const t = useTranslations("invoicesList.pdfLoading");

  useEffect(() => {
    if (isLoading) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isLoading]);

  if (!isLoading) return null;

  return (
    <div className="fixed inset-0 z-300 flex items-center justify-center bg-gray-950/50 backdrop-blur-sm">
      <div className="bg-white rounded-lg shadow-lg p-6 flex flex-col items-center">
        <svg
          role="img"
          aria-label={t("label")}
          className="animate-spin h-8 w-8 text-blue-600 mb-3"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
          />
        </svg>
        <p className="text-gray-700 font-medium">{t("text")}</p>
        <p className="text-sm text-gray-500">{t("helper")}</p>
      </div>
    </div>
  );
}
