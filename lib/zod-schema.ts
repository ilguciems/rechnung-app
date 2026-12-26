import { z } from "zod";

import { isCountryCode } from "@/lib/countries";
import {
  ELECTRONIC_ADDRESS_SCHEMES,
  type ElectronicAddressScheme,
  electronicAddressProblem,
} from "@/lib/einvoice/electronic-address";
import {
  bicRegex,
  genericIbanRegex,
  germanIbanRegex,
  isValidIbanChecksum,
} from "@/lib/iban-utils";
import { normalizePhone } from "@/lib/phone-utils";
import { TAX_TREATMENTS } from "@/lib/tax-treatment";
import { UNIT_CODES } from "@/lib/units";
import { vatIdErrorMessage } from "@/lib/vat-id";

export const EInvoiceFormatEnum = z.enum(["HYBRID", "BOTH"]);

export const LegalFormEnum = z.enum([
  "KLEINGEWERBE",
  "FREIBERUFLER",
  "GBR",
  "EINZELKAUFMANN",
  "OHG",
  "KG",
  "GMBH_CO_KG",
  "GMBH",
  "UG",
  "AG",
  "KGaA",
  "SE",
  "EWIV",
]);

export const VAT_REQUIRED_FORMS = [
  "GMBH",
  "UG",
  "AG",
  "OHG",
  "KG",
  "GMBH_CO_KG",
  "KGaA",
  "SE",
  "EWIV",
];

export const HANDELSREGISTER_REQUIRED_FORMS = [
  "GMBH",
  "UG",
  "AG",
  "OHG",
  "KG",
  "GMBH_CO_KG",
  "KGaA",
  "SE",
  "EWIV",
  "EINZELKAUFMANN",
];

const taxRateField = z
  .number({ error: "Steuersatz erforderlich" })
  .min(0, "Steuersatz muss zwischen 0 und 100 liegen")
  .max(100, "Steuersatz muss zwischen 0 und 100 liegen");

/** ISO 3166-1 alpha-2, the shape an e-invoice expects in BT-40 and BT-55. */
const countryField = z
  .string({ error: "Land ist erforderlich" })
  .trim()
  .toUpperCase()
  .refine(isCountryCode, "Land ist erforderlich");

const companyFields = z.object({
  name: z.string().min(2, "Name ist erforderlich"),
  street: z.string().min(2, "Straße ist erforderlich"),
  city: z.string().min(2, "Stadt ist erforderlich"),
  zipCode: z.string().min(2, "PLZ ist erforderlich"),
  houseNumber: z.string().min(1, "Hausnummer ist erforderlich"),
  addressSupplement: z
    .string()
    .trim()
    .max(60, "Adresszusatz ist zu lang")
    .optional()
    .nullable(),
  country: countryField,
  phone: z
    .string()
    .min(6, "Telefon ist erforderlich")
    .transform((val) => normalizePhone(val))
    .refine(
      (val) => /^\+\d{8,15}$/.test(val as string),
      "Bitte geben Sie eine gültige Telefonnummer im internationalen Format ein",
    ),
  email: z.email("Ungültige E-Mail"),
  contactPoint: z
    .string()
    .trim()
    .max(60, "Ansprechpartner ist zu lang")
    .optional()
    .nullable(),
  isSubjectToVAT: z.boolean(),
  firstTaxRate: taxRateField.default(19).optional().nullable(),
  secondTaxRate: taxRateField.default(7).optional().nullable(),
  logoUrl: z.string().optional().nullable(),
  legalForm: LegalFormEnum,

  steuernummer: z.string().optional().nullable(),
  ustId: z.string().optional().nullable(),
  handelsregisternummer: z.string().optional().nullable(),
  eInvoiceEnabled: z.boolean().optional(),
  eInvoiceFormat: EInvoiceFormatEnum.optional(),
  defaultCustomerIsBusiness: z.boolean().optional(),

  iban: z
    .string()
    .min(2, "IBAN ist erforderlich")
    .transform((v) => v?.replace(/\s+/g, "").toUpperCase() ?? null)
    .refine(
      (v) => {
        if (!genericIbanRegex.test(v)) return false;
        if (v.startsWith("DE") && !germanIbanRegex.test(v)) return false;
        return isValidIbanChecksum(v);
      },
      { message: "Ungültige IBAN" },
    )
    .transform((v) => {
      if (!v) return v;
      return v.replace(/(.{4})/g, "$1 ").trim();
    }),
  bic: z
    .string()
    .min(2, "BIC ist erforderlich")
    .trim()
    .transform((v) => v?.toUpperCase() ?? null)
    .refine((v) => bicRegex.test(v), {
      message: "Ungültiges BIC-Format",
    }),

  bank: z
    .string({ error: "Bank ist erforderlich" })
    .min(2, "Bank ist erforderlich"),
});

export const companySchema = companyFields.superRefine((data, ctx) => {
  const { iban, bic, country: countryCode } = data;

  // --- IBAN ---
  if (iban) {
    if (!iban.startsWith(countryCode)) {
      ctx.addIssue({
        path: ["iban"],
        message: `IBAN sollte mit "${countryCode}" beginnen`,
        code: "custom",
      });
    }
  }

  // --- BIC ---
  if (bic && !bic.includes(countryCode)) {
    ctx.addIssue({
      path: ["bic"],
      message: `BIC sollte den Ländercode "${countryCode}" enthalten`,
      code: "custom",
    });
  }

  // --- Steuernummer / USt-IdNr ---
  if (!data.steuernummer && !data.ustId) {
    ctx.addIssue({
      code: "custom",
      message:
        "Bitte geben Sie entweder die Steuernummer oder die USt-IdNr. an.",
      path: ["steuernummer"],
    });
  }

  // --- Handelsregisternummer ---
  if (
    VAT_REQUIRED_FORMS.includes(data.legalForm) &&
    !data.handelsregisternummer
  ) {
    ctx.addIssue({
      code: "custom",
      message: "Handelsregisternummer ist für diese Rechtsform erforderlich.",
      path: ["handelsregisternummer"],
    });
  }

  // --- Handelsregisternummer ---
  const requiresHandelsregister = HANDELSREGISTER_REQUIRED_FORMS.includes(
    data.legalForm,
  );

  if (requiresHandelsregister && !data.handelsregisternummer?.trim()) {
    ctx.addIssue({
      path: ["handelsregisternummer"],
      message: "Handelsregisternummer ist für diese Rechtsform erforderlich.",
      code: "custom",
    });
  }
});

/**
 * Payload accepted by the company API. Any subset of the fields is allowed —
 * the form only sends the ones the user touched — and unknown keys are dropped,
 * so a request cannot smuggle in `id`, `lastInvoiceNumber` or similar.
 * The tax rates are re-declared without their defaults, otherwise a request
 * that leaves them out would silently reset them to 19 and 7.
 */
export const companyPayloadSchema = companyFields.partial().extend({
  firstTaxRate: taxRateField.nullish(),
  secondTaxRate: taxRateField.nullish(),
});

/**
 * Payload for creating a company: the columns without a database default have
 * to be there, everything else keeps its default.
 */
export const companyCreateSchema = companyPayloadSchema.extend({
  name: companyFields.shape.name,
  street: companyFields.shape.street,
  houseNumber: companyFields.shape.houseNumber,
  zipCode: companyFields.shape.zipCode,
  city: companyFields.shape.city,
  phone: companyFields.shape.phone,
  email: companyFields.shape.email,
  iban: companyFields.shape.iban,
  bic: companyFields.shape.bic,
  bank: companyFields.shape.bank,
});

export type Company = z.infer<typeof companySchema>;

export const invoiceItemSchema = z.object({
  description: z.string().min(2, "Beschreibung erforderlich"),
  quantity: z
    .number({ error: "Menge erforderlich" })
    .min(1, "Menge muss mindestens 1 sein"),
  unitCode: z.enum(UNIT_CODES).nullish(),
  unitPrice: z
    .number({ error: "Preis erforderlich" })
    .min(0.01, "Preis muss positiv sein")
    .max(9_999_999_999.99, "Preis ist zu hoch"),
  taxRate: z.number().min(0).max(100).default(19).optional().nullable(),
});

export type InvoiceItem = z.infer<typeof invoiceItemSchema>;

const electronicAddressFormatMessage = (
  scheme: ElectronicAddressScheme | null | undefined,
): string => {
  switch (scheme) {
    case "0204":
      return "Ungültige Leitweg-ID (erwartet z. B. 04011000-12345-34)";
    case "0088":
      return "Ungültige GLN (13 Ziffern erwartet)";
    default:
      return "Ungültige E-Mail-Adresse";
  }
};

/**
 * What is wrong with the electronic address under the chosen scheme, or
 * undefined when there is nothing to report. The form renders this while the
 * user types; the schema uses it to block an invalid invoice.
 */
export const electronicAddressErrorMessage = (
  address: string | null | undefined,
  scheme: ElectronicAddressScheme | null | undefined,
): string | undefined => {
  const problem = electronicAddressProblem(address, scheme);
  if (!problem) return undefined;

  return problem === "required"
    ? "Für das gewählte Schema wird eine elektronische Adresse benötigt"
    : electronicAddressFormatMessage(scheme);
};

export const invoiceSchema = z
  .object({
    customerName: z.string().min(2, "Name ist erforderlich"),
    customerStreet: z.string().min(2, "Straße ist erforderlich"),
    customerHouseNumber: z.string().min(1, "Hausnummer ist erforderlich"),
    customerAddressSupplement: z
      .string()
      .trim()
      .max(60, "Adresszusatz ist zu lang")
      .optional()
      .nullable(),
    customerCity: z.string().min(2, "Stadt ist erforderlich"),
    customerZipCode: z.string().min(2, "PLZ ist erforderlich"),
    customerCountry: countryField,
    buyerReference: z
      .string()
      .trim()
      .max(60, "Referenz ist zu lang")
      .optional()
      .nullable(),
    customerPhone: z
      .string()
      .transform((val) => normalizePhone(val))
      .refine(
        (val) => val === "" || /^\+\d{8,15}$/.test(val),
        "Bitte geben Sie eine gültige Telefonnummer im internationalen Format ein",
      )
      .optional()
      .nullish(),

    // Omitted means business: clients and fixtures that predate the flag keep
    // the behaviour they had, and a private customer is always explicit.
    customerIsBusiness: z.boolean().optional(),

    // §13b UStG: the recipient owes the VAT. Per document; absent means the
    // standard treatment, as every row and fixture that predates it.
    taxTreatment: z.enum(TAX_TREATMENTS).optional(),

    // BT-48: the buyer's VAT identifier; mandatory under reverse charge
    // (BR-AE-10) and useful on any invoice to a business.
    customerVatId: z
      .string()
      .trim()
      .max(20, "USt-IdNr. ist zu lang")
      .optional()
      .nullable(),

    // BT-49: an optional electronic address (Leitweg-ID, GLN, email) with its
    // EAS scheme. Empty falls back to the email under the email scheme.
    customerElectronicAddress: z
      .string()
      .trim()
      .max(60, "Elektronische Adresse ist zu lang")
      .optional()
      .nullable(),
    customerElectronicAddressScheme: z
      .enum(ELECTRONIC_ADDRESS_SCHEMES)
      .optional()
      .nullable(),

    // BT-29: the supplier number this buyer assigned ("Lieferantennummer").
    sellerIdentifier: z
      .string()
      .trim()
      .max(60, "Lieferantennummer ist zu lang")
      .optional()
      .nullable(),

    customerEmail: z
      .email("Ungültige E-Mail")
      .or(z.literal(""))
      .optional()
      .nullish(),
    paidAtIssue: z.boolean().optional(),
    paymentMethod: z.string().trim().max(100).optional().nullish(),
    // BT-72 from a plain `<input type="date">`: an ISO date or nothing, which
    // means "the day of the invoice".
    serviceDate: z.iso
      .date("Ungültiges Leistungsdatum")
      .or(z.literal(""))
      .optional()
      .nullable(),
    items: z
      .array(invoiceItemSchema)
      .min(1, "Mindestens eine Position erforderlich"),
  })
  .superRefine((data, ctx) => {
    // An invoice that states the amount was already received has to name how it
    // was paid: the method is part of the wording frozen into the document.
    if (data.paidAtIssue && !data.paymentMethod?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["paymentMethod"],
        message: "Zahlungsart ist erforderlich",
      });
    }

    // BT-49: the chosen EAS scheme decides what the electronic address has to
    // look like. A private customer never gets an e-invoice and the fields are
    // hidden there, so the check does not apply.
    if (data.customerIsBusiness !== false) {
      const message = electronicAddressErrorMessage(
        data.customerElectronicAddress,
        data.customerElectronicAddressScheme,
      );

      if (message) {
        ctx.addIssue({
          code: "custom",
          path: ["customerElectronicAddress"],
          message,
        });
      }
    }

    // §13b UStG works between entrepreneurs only, and a reverse charge
    // document needs the buyer's VAT identifier (BR-AE-10, fatal). A private
    // customer has neither: the fields are hidden there, so nothing to check.
    const reverseCharge = data.taxTreatment === "REVERSE_CHARGE";

    if (reverseCharge && data.customerIsBusiness === false) {
      ctx.addIssue({
        code: "custom",
        path: ["taxTreatment"],
        message: "Reverse Charge ist nur für Geschäftskunden möglich",
      });
    }

    if (data.customerIsBusiness !== false) {
      const vatIdError = vatIdErrorMessage(data.customerVatId, {
        required: reverseCharge,
      });

      if (vatIdError) {
        ctx.addIssue({
          code: "custom",
          path: ["customerVatId"],
          message: vatIdError,
        });
      }
    }
  });

export type Invoice = z.infer<typeof invoiceSchema>;

/**
 * The delivery channel is frozen when the invoice is created, so an invoice
 * planned for email has to carry an address at that moment — without one it
 * silently falls back to post and the customer never gets a mail.
 */
export const invoiceSchemaFor = (
  isEmailDeliveryEnabled: boolean,
  message: string,
) =>
  invoiceSchema.superRefine((data, ctx) => {
    if (isEmailDeliveryEnabled && !data.customerEmail?.trim()) {
      ctx.addIssue({ code: "custom", message, path: ["customerEmail"] });
    }
  });

const MAX_FILE_SIZE = 5000000;
const ACCEPTED_IMAGE_TYPES = ["image/png"];

export const uploadSchema = z.object({
  file: z
    .any()
    // To not allow empty files
    .refine((files) => files?.length >= 1, {
      message: "Datei ist erforderlich",
    })
    // To not allow files other than images
    .refine((files) => ACCEPTED_IMAGE_TYPES.includes(files?.[0]?.type), {
      message: "nur PNG-Dateien sind erlaubt.",
    })
    // To not allow files larger than 5MB
    .refine((files) => files?.[0]?.size <= MAX_FILE_SIZE, {
      message: "Datei darf nicht mehr als 5MB groß sein.",
    }),
});

export type UploadData = z.infer<typeof uploadSchema>;

// Auth schemas

export const signUpSchema = z
  .object({
    name: z.string().min(5, { message: "Muss mindestens 5 Zeichen lang sein" }),
    email: z.email({ message: "Ungültige E-Mail" }),
    password: z
      .string()
      .min(8, { message: "Muss mindestens 8 Zeichen lang sein" }),
    confirmPassword: z
      .string()
      .min(8, { message: "Muss mindestens 8 Zeichen lang sein" }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Die Passwörter stimmen nicht überein.",
    path: ["confirmPassword"],
  });

export type SignUpType = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: z.email({ message: "Ungültige E-Mail" }),
  password: z
    .string()
    .min(8, { message: "Muss mindestens 8 Zeichen lang sein" }),
});

export type SignInType = z.infer<typeof signInSchema>;

export const forgotPasswordSchema = z.object({
  email: z.email({ message: "Ungültige E-Mail" }),
});

export type ForgotPasswordType = z.infer<typeof forgotPasswordSchema>;

export const emailVerificationSchema = z.object({
  email: z.email({ message: "Ungültige E-Mail" }),
});

export type emailVerificationType = z.infer<typeof emailVerificationSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, { message: "Muss mindestens 8 Zeichen lang sein" }),
    confirmPassword: z
      .string()
      .min(8, { message: "Muss mindestens 8 Zeichen lang sein" }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Die Passwörter stimmen nicht überein.",
    path: ["confirmPassword"],
  });

export type ResetPasswordType = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    // Passwords set before the 8-character rule must still be changeable,
    // and a wrong one is rejected by the server anyway.
    currentPassword: z
      .string()
      .min(1, { message: "Bitte geben Sie Ihr aktuelles Passwort ein." }),
    newPassword: z
      .string()
      .min(8, { message: "Muss mindestens 8 Zeichen lang sein" }),
    confirmPassword: z
      .string()
      .min(8, { message: "Muss mindestens 8 Zeichen lang sein" }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Die Passwörter stimmen nicht überein.",
    path: ["confirmPassword"],
  });

export type ChangePasswordType = z.infer<typeof changePasswordSchema>;

export const updateNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { message: "Muss mindestens 2 Zeichen lang sein" }),
});

export type UpdateNameType = z.infer<typeof updateNameSchema>;

export const sendInviteSchema = z.object({
  email: z.email({ message: "Ungültige E-Mail" }),
  role: z.enum(["admin", "member"]),
});

export type SendInviteType = z.infer<typeof sendInviteSchema>;

export const organizationNameSchema = z.object({ name: z.string().min(2) });

export type OrganizationNameType = z.infer<typeof organizationNameSchema>;

export const organizationMembershipSchema = z.object({
  role: z.enum(["admin", "member"]),
  user: z.object({ id: z.string(), name: z.string(), email: z.email() }),
});

export type OrganizationMembershipType = z.infer<
  typeof organizationMembershipSchema
>;

export const organizationConfigMailSchema = z.object({
  publicKeyEnc: z.string(),
  privateKeyEnc: z.string(),
  fromEmail: z.email(),
  fromName: z.string().min(1),
  isEnabled: z.boolean(),
});

export type OrganizationConfigMailType = z.infer<
  typeof organizationConfigMailSchema
>;
