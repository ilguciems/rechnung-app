import { useTranslations } from "next-intl";
import LoadingDialog from "@/app/components/LoadingDialog";

export default function PdfLoadingModal({
  isLoading,
  kind = "pdf",
}: {
  isLoading: boolean;
  kind?: "pdf" | "xml";
}) {
  const t = useTranslations(
    kind === "xml" ? "invoicesList.xmlLoading" : "invoicesList.pdfLoading",
  );

  return (
    <LoadingDialog open={isLoading} title={t("text")} helper={t("helper")} />
  );
}
