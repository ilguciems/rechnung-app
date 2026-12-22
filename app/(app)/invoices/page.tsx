import { InvoiceSection, InvoicesListSection } from "@/app/components";

export default function InvoicesPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <InvoiceSection />
      <InvoicesListSection />
    </div>
  );
}
