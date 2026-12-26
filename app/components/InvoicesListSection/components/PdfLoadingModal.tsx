import { useTranslations } from "next-intl";
import LoadingDialog from "@/app/components/LoadingDialog";

export default function PdfLoadingModal({ isLoading }: { isLoading: boolean }) {
  const t = useTranslations("invoicesList.pdfLoading");

  return (
    <LoadingDialog open={isLoading} title={t("text")} helper={t("helper")} />
  );
}
