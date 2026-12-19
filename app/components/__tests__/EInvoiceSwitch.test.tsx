import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useForm } from "react-hook-form";
import { eInvoiceReadiness } from "@/lib/einvoice/readiness";
import type { Company } from "@/lib/zod-schema";
import deMessages from "@/messages/de.json";
import { EInvoiceSwitch } from "../EInvoiceSwitch";

const seller = (overrides: Partial<Company> = {}): Partial<Company> => ({
  ustId: "DE123456789",
  steuernummer: null,
  contactPoint: "Buchhaltung",
  phone: "+491790000000",
  email: "beispiel@example.com",
  eInvoiceEnabled: false,
  ...overrides,
});

function Harness({ values }: { values: Partial<Company> }) {
  const { control, register, formState } = useForm<Company>({
    defaultValues: values,
  });

  return (
    <NextIntlClientProvider locale="de" messages={deMessages}>
      <EInvoiceSwitch
        control={control}
        register={register}
        errors={formState.errors}
      />
    </NextIntlClientProvider>
  );
}

const toggle = () =>
  screen.getByLabelText("E-Rechnungen ausstellen (XRechnung/ZUGFeRD)");

describe("EInvoiceSwitch", () => {
  it("stays locked and names what is missing", () => {
    render(<Harness values={seller({ contactPoint: null })} />);

    expect(toggle()).toBeDisabled();
    expect(toggle()).not.toBeChecked();
    expect(
      screen.getByText(/Noch nicht möglich, es fehlt: Ansprechpartner/),
    ).toBeInTheDocument();
  });

  it("unlocks once the seller holds everything an e-invoice needs", () => {
    render(<Harness values={seller()} />);

    expect(toggle()).toBeEnabled();
    expect(
      screen.getByText(/PDF\/A-3 mit eingebetteter XRechnung/),
    ).toBeInTheDocument();
  });

  it("says that private customers and § 19 businesses are not obliged", () => {
    render(
      <Harness values={seller({ ustId: null, steuernummer: "123/123/123" })} />,
    );

    expect(
      screen.getByText(
        /Gegenüber Privatkunden und für Kleinunternehmer nach § 19 UStG ist sie freiwillig/,
      ),
    ).toBeInTheDocument();
  });

  it("can still be switched off when a field it needs disappears", () => {
    // Otherwise the company form could not be saved at all: the switch would be
    // stuck on, and the server refuses a save that leaves it on without the fields.
    render(
      <Harness
        values={seller({ contactPoint: null, eInvoiceEnabled: true })}
      />,
    );

    expect(toggle()).toBeChecked();
    expect(toggle()).toBeEnabled();
    expect(
      screen.getByText(/Die E-Rechnung ist eingeschaltet, aber es fehlt/),
    ).toBeInTheDocument();
  });

  it("offers the customer base once e-invoicing is on", () => {
    render(
      <Harness
        values={seller({
          eInvoiceEnabled: true,
          defaultCustomerIsBusiness: false,
        })}
      />,
    );

    expect(screen.getByLabelText("Kundenkreis")).toHaveValue("false");
  });

  it("hides the customer base while e-invoicing is off", () => {
    render(<Harness values={seller()} />);

    expect(screen.queryByLabelText("Kundenkreis")).not.toBeInTheDocument();
  });

  it("agrees with the readiness list the server uses", () => {
    const values = seller({ ustId: null, steuernummer: null });

    render(<Harness values={values} />);

    expect(eInvoiceReadiness(values).missing).toContain("taxIdentifier");
    expect(screen.getByText(/Steuernummer oder USt-IdNr/)).toBeInTheDocument();
  });
});
