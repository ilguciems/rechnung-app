import "dotenv/config";

import type { Prisma } from "@/app/generated/prisma/client";
import { customerKey } from "@/lib/customer-key";
import { prisma } from "@/lib/prisma-client";

/**
 * Seeds a demo dataset for the statistics page into the local database.
 *
 * Usage:
 *   pnpm exec tsx scripts/seed-demo-statistics.ts --email you@example.org --wipe
 *   pnpm exec tsx scripts/seed-demo-statistics.ts --company-id <id> --wipe
 *
 * `--wipe` deletes the invoices, storons, archives and customers of that
 * company first, so the result is reproducible. The generated data covers
 * three calendar years (year-2, year-1, current), every status, stornos with
 * and without refunds, both delivery channels and the §19 → VAT switch in
 * year-1 (the 2024 snapshot is a Kleinunternehmer one).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const argValue = (name: string) => {
  const index = process.argv.indexOf(`--${name}`);

  return index >= 0 ? process.argv[index + 1] : undefined;
};

const hasFlag = (name: string) => process.argv.includes(`--${name}`);

// Deterministic PRNG so a re-run with --wipe produces the same dataset.
const makeRandom = (seed: number) => {
  let state = seed;

  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const pick = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length)];

const weightedPick = <T>(
  items: readonly { value: T; weight: number }[],
  random: () => number,
): T => {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = random() * total;

  for (const item of items) {
    roll -= item.weight;
    if (roll <= 0) return item.value;
  }

  return items[items.length - 1].value;
};

const at = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour, 0, 0, 0);

type CustomerSeed = {
  key: string;
  name: string;
  isBusiness: boolean;
  street: string;
  houseNumber: string;
  zipCode: string;
  city: string;
  email: string;
  phone: string;
  vatId: string | null;
  since: [number, number];
  weight: number;
};

const CUSTOMER_SEEDS: CustomerSeed[] = [
  {
    key: "studio",
    name: "Muster Studio GmbH",
    isBusiness: true,
    street: "Musterstraße",
    houseNumber: "12",
    zipCode: "10115",
    city: "Berlin",
    email: "kontakt@muster-studio.de",
    phone: "+49 30 1234567",
    vatId: "DE111111111",
    since: [0, 1],
    weight: 5,
  },
  {
    key: "nordlicht",
    name: "Nordlicht Design GmbH",
    isBusiness: true,
    street: "Hafenweg",
    houseNumber: "4",
    zipCode: "20457",
    city: "Hamburg",
    email: "hello@nordlicht-design.de",
    phone: "+49 40 2345678",
    vatId: "DE222222222",
    since: [0, 2],
    weight: 4,
  },
  {
    key: "techwerk",
    name: "Techwerk AG",
    isBusiness: true,
    street: "Innovationsallee",
    houseNumber: "9",
    zipCode: "80333",
    city: "München",
    email: "einkauf@techwerk.ag",
    phone: "+49 89 3456789",
    vatId: "DE333333333",
    since: [0, 4],
    weight: 3,
  },
  {
    key: "meyerbau",
    name: "Meyer Bau GmbH",
    isBusiness: true,
    street: "Baustraße",
    houseNumber: "27",
    zipCode: "50667",
    city: "Köln",
    email: "rechnung@meyer-bau.de",
    phone: "+49 221 4567890",
    vatId: "DE444444444",
    since: [1, 3],
    weight: 2,
  },
  {
    key: "berger",
    name: "Kanzlei Berger & Partner",
    isBusiness: true,
    street: "Justizplatz",
    houseNumber: "3",
    zipCode: "60311",
    city: "Frankfurt am Main",
    email: "buchhaltung@kanzlei-berger.de",
    phone: "+49 69 5678901",
    vatId: "DE555555555",
    since: [1, 1],
    weight: 2.5,
  },
  {
    key: "sonnenschein",
    name: "Bäckerei Sonnenschein",
    isBusiness: true,
    street: "Marktplatz",
    houseNumber: "8",
    zipCode: "01067",
    city: "Dresden",
    email: "info@baeckerei-sonnenschein.de",
    phone: "+49 351 6789012",
    vatId: "DE666666666",
    since: [0, 7],
    weight: 2,
  },
  {
    key: "vogel",
    name: "Praxis Dr. Vogel",
    isBusiness: true,
    street: "Gesundheitsweg",
    houseNumber: "15",
    zipCode: "70173",
    city: "Stuttgart",
    email: "praxis@dr-vogel.de",
    phone: "+49 711 7890123",
    vatId: "DE777777777",
    since: [2, 2],
    weight: 2,
  },
  {
    key: "schmidt",
    name: "Anna Schmidt",
    isBusiness: false,
    street: "Lindenstraße",
    houseNumber: "21",
    zipCode: "10969",
    city: "Berlin",
    email: "anna.schmidt@example.de",
    phone: "+49 30 8901234",
    vatId: null,
    since: [0, 3],
    weight: 2,
  },
  {
    key: "weber",
    name: "Thomas Weber",
    isBusiness: false,
    street: "Am Park",
    houseNumber: "6",
    zipCode: "04109",
    city: "Leipzig",
    email: "thomas.weber@example.de",
    phone: "+49 341 9012345",
    vatId: null,
    since: [1, 4],
    weight: 1.5,
  },
  {
    key: "braun",
    name: "Michael Braun",
    isBusiness: false,
    street: "Gartenweg",
    houseNumber: "2",
    zipCode: "53111",
    city: "Bonn",
    email: "michael.braun@example.de",
    phone: "+49 228 0123456",
    vatId: null,
    since: [0, 10],
    weight: 1.5,
  },
  {
    key: "klein",
    name: "Julia Klein",
    isBusiness: false,
    street: "Bergstraße",
    houseNumber: "30",
    zipCode: "69115",
    city: "Heidelberg",
    email: "julia.klein@example.de",
    phone: "+49 6221 123456",
    vatId: null,
    since: [2, 5],
    weight: 1.5,
  },
];

type ServiceSeed = {
  description: string;
  unitCode: string;
  taxRate: number | null;
  quantities: number[];
  prices: number[];
  reverseCharge?: boolean;
};

const SERVICES: ServiceSeed[] = [
  {
    description: "Webdesign & Umsetzung",
    unitCode: "C62",
    taxRate: 19,
    quantities: [1],
    prices: [380, 540, 860, 1240, 1590],
  },
  {
    description: "Beratung (Stunde)",
    unitCode: "HUR",
    taxRate: 19,
    quantities: [2, 3, 4, 6, 8],
    prices: [95, 110, 125, 145],
  },
  {
    description: "Wartungspauschale",
    unitCode: "LS",
    taxRate: 19,
    quantities: [1],
    prices: [120, 180, 260, 340, 480],
  },
  {
    description: "Logo-Entwicklung",
    unitCode: "C62",
    taxRate: 19,
    quantities: [1],
    prices: [450, 690, 890],
  },
  {
    description: "Content-Pflege (Tag)",
    unitCode: "DAY",
    taxRate: 19,
    quantities: [1, 2, 3],
    prices: [320, 380, 450, 560],
  },
  {
    description: "Hosting (Jahr)",
    unitCode: "LS",
    taxRate: 19,
    quantities: [1],
    prices: [180, 240, 360],
  },
  {
    description: "Fachbuch „Praxiswissen Rechnungswesen“",
    unitCode: "C62",
    taxRate: 7,
    quantities: [1],
    prices: [29.9, 39.9, 49.9],
  },
];

const REVERSE_CHARGE_SERVICE: ServiceSeed = {
  description: "Bauleistung (§ 13b UStG)",
  unitCode: "C62",
  taxRate: 19,
  quantities: [1],
  prices: [640, 980, 1450, 2100],
  reverseCharge: true,
};

const REGULAR_SERVICES = SERVICES;

const pickPaymentMethod = (random: () => number): string | null => {
  const roll = random();

  if (roll < 0.55) return "Überweisung";
  if (roll < 0.68) return "SEPA-Lastschrift";
  if (roll < 0.8) return "PayPal";
  if (roll < 0.86) return "Kreditkarte";
  if (roll < 0.9) return "Barzahlung";

  return null;
};

const pickPrepaidMethod = (random: () => number): string => {
  const roll = random();

  if (roll < 0.5) return "Vorkasse";
  if (roll < 0.8) return "PayPal";

  return "Barzahlung";
};

const PAYMENT_DELAYS = [7, 12, 18, 25, 28, 35, 42];

const main = async () => {
  const email = argValue("email");
  const companyIdArg = argValue("company-id");
  const wipe = hasFlag("wipe");

  if (!email && !companyIdArg) {
    console.error(
      "Usage: pnpm exec tsx scripts/seed-demo-statistics.ts --email <admin email> [--wipe]",
    );
    process.exit(1);
  }

  const company = companyIdArg
    ? await prisma.company.findUnique({ where: { id: companyIdArg } })
    : (
        await prisma.organizationMember.findFirst({
          where: {
            user: { email },
            organization: { company: { isNot: null } },
          },
          select: { organization: { select: { company: true } } },
        })
      )?.organization.company;

  if (!company) {
    console.error("No company found for the given email/company id.");

    return process.exit(1);
  }

  const membership = await prisma.organizationMember.findFirst({
    where: { organization: { companyId: company.id } },
    orderBy: { role: "asc" },
    select: { userId: true, user: { select: { email: true } } },
  });

  if (!membership) {
    console.error(
      "The company has no organization member to own the invoices.",
    );

    return process.exit(1);
  }

  const userId = membership.userId;
  const org = await prisma.organization.findFirst({
    where: { companyId: company.id },
    select: { id: true },
  });

  console.log(
    `Seeding demo statistics for company "${company.name}" (${company.id}), created by ${membership.user.email}`,
  );

  if (wipe) {
    const deleted = await prisma.$transaction([
      prisma.documentArchive.deleteMany({
        where: { invoice: { companyId: company.id } },
      }),
      prisma.item.deleteMany({ where: { invoice: { companyId: company.id } } }),
      prisma.invoice.deleteMany({
        where: { companyId: company.id, documentType: "STORNO" },
      }),
      prisma.invoice.deleteMany({ where: { companyId: company.id } }),
      prisma.customer.deleteMany({ where: { companyId: company.id } }),
    ]);
    console.log(
      `Wiped: ${deleted.map((entry) => entry.count).join(" / ")} rows (archives / items / storons / invoices / customers)`,
    );
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  const year2024 = currentYear - 2;
  const year2025 = currentYear - 1;
  const historicalStart = at(year2024, 1, 2);

  const random = makeRandom(20241226);

  // The 2024 snapshot is a Kleinunternehmer one: no VAT, no e-invoice. The
  // year-1 snapshot switches the company to VAT and the e-invoice.
  const latestSnapshot = await prisma.companySnapshot.findFirst({
    where: { companyId: company.id },
    orderBy: { createdAt: "desc" },
  });
  const snapshotBase: Omit<
    Prisma.CompanySnapshotUncheckedCreateInput,
    "id" | "createdAt"
  > = latestSnapshot
    ? (({ id: _id, createdAt: _createdAt, ...rest }) => rest)(latestSnapshot)
    : {
        name: company.name,
        street: company.street,
        houseNumber: company.houseNumber,
        addressSupplement: company.addressSupplement,
        zipCode: company.zipCode,
        city: company.city,
        country: company.country,
        phone: company.phone,
        email: company.email,
        contactPoint: company.contactPoint,
        iban: company.iban,
        bic: company.bic,
        bank: company.bank,
        logoUrl: company.logoUrl,
        isSubjectToVAT: company.isSubjectToVAT,
        firstTaxRate: company.firstTaxRate,
        secondTaxRate: company.secondTaxRate,
        legalForm: company.legalForm,
        steuernummer: company.steuernummer,
        ustId: company.ustId,
        handelsregisternummer: company.handelsregisternummer,
        eInvoiceEnabled: company.eInvoiceEnabled,
        eInvoiceFormat: company.eInvoiceFormat,
        companyId: company.id,
      };

  const snapshot2024 = await prisma.companySnapshot.create({
    data: {
      ...snapshotBase,
      isSubjectToVAT: false,
      eInvoiceEnabled: false,
      firstTaxRate: null,
      secondTaxRate: null,
      createdAt: at(year2024, 1, 2, 9),
    },
  });
  const snapshot2025 = await prisma.companySnapshot.create({
    data: {
      ...snapshotBase,
      isSubjectToVAT: true,
      eInvoiceEnabled: true,
      createdAt: at(year2025, 1, 2, 9),
    },
  });

  await prisma.organization.updateMany({
    where: { companyId: company.id },
    data: { createdAt: historicalStart },
  });
  await prisma.company.update({
    where: { id: company.id },
    data: {
      createdAt: historicalStart,
      lastInvoiceNumber: 0,
      lastStornoNumber: 0,
      lastCustomerNumber: 0,
    },
  });

  const customers = new Map<
    string,
    CustomerSeed & { id: string; customerNumber: string; sinceDate: Date }
  >();
  let customerCounter = 0;
  for (const seed of CUSTOMER_SEEDS) {
    customerCounter += 1;
    const sinceYear =
      seed.since[0] === 0
        ? year2024
        : seed.since[0] === 1
          ? year2025
          : currentYear;
    const sinceDate = at(sinceYear, seed.since[1], 1, 9);
    const customerNumber = `K-${String(customerCounter).padStart(4, "0")}`;
    const created = await prisma.customer.create({
      data: {
        companyId: company.id,
        customerNumber,
        normalizedKey: customerKey({
          name: seed.name,
          street: seed.street,
          houseNumber: seed.houseNumber,
          zipCode: seed.zipCode,
          city: seed.city,
          country: "DE",
          email: seed.email,
          phone: seed.phone,
        }),
        name: seed.name,
        street: seed.street,
        houseNumber: seed.houseNumber,
        zipCode: seed.zipCode,
        city: seed.city,
        country: "DE",
        email: seed.email,
        phone: seed.phone,
        isBusiness: seed.isBusiness,
        vatId: seed.vatId,
        electronicAddress: seed.isBusiness ? seed.email : null,
        electronicAddressScheme: seed.isBusiness ? "EM" : null,
        createdAt: sinceDate,
      },
    });
    customers.set(seed.key, {
      ...seed,
      id: created.id,
      customerNumber,
      sinceDate,
    });
  }

  type CustomerRow = CustomerSeed & {
    id: string;
    customerNumber: string;
    sinceDate: Date;
  };

  let invoiceCounter = 0;
  let stornoCounter = 0;

  type LineSeed = {
    description: string;
    quantity: number;
    unitCode: string;
    unitPrice: number;
    taxRate: number | null;
  };

  type InvoiceResult = Prisma.InvoiceGetPayload<{
    include: { items: true };
  }>;

  const customerInvoiceData = (customer: CustomerRow) => ({
    customerId: customer.id,
    customerNumber: customer.customerNumber,
    customerName: customer.name,
    customerStreet: customer.street,
    customerHouseNumber: customer.houseNumber,
    customerZipCode: customer.zipCode,
    customerCity: customer.city,
    customerCountry: "DE",
    customerEmail: customer.email,
    customerPhone: customer.phone,
    customerIsBusiness: customer.isBusiness,
    customerVatId: customer.vatId,
    customerElectronicAddress: customer.isBusiness ? customer.email : null,
    customerElectronicAddressScheme: customer.isBusiness ? "EM" : null,
  });

  const createInvoice = async (spec: {
    createdAt: Date;
    customer: CustomerRow;
    lines: LineSeed[];
    taxTreatment?: "STANDARD" | "REVERSE_CHARGE";
    paidAt?: Date | null;
    paidAtIssue?: boolean;
    paymentMethod?: string | null;
    dispatchedAt?: Date | null;
    dispatchChannel?: "EMAIL" | "POST" | null;
    deliveryMethod?: "EMAIL" | "POST";
    reminder?: {
      level: number;
      first?: Date | null;
      second?: Date | null;
      third?: Date | null;
    };
  }): Promise<InvoiceResult> => {
    invoiceCounter += 1;
    const status = spec.paidAt ? "PAID" : "OPEN";
    const snapshot =
      spec.createdAt.getFullYear() >= year2025 ? snapshot2025 : snapshot2024;

    const created = await prisma.invoice.create({
      data: {
        invoiceNumber: `INV-${spec.createdAt.getFullYear()}-${String(invoiceCounter).padStart(4, "0")}`,
        companyId: company.id,
        companySnapshotId: snapshot.id,
        documentType: "INVOICE",
        status,
        isPaid: status === "PAID",
        paidAt: spec.paidAt ?? null,
        paidAtIssue: spec.paidAtIssue ?? false,
        paymentMethod: spec.paymentMethod ?? null,
        createdByUserId: userId,
        createdAt: spec.createdAt,
        serviceDate: spec.createdAt,
        ...customerInvoiceData(spec.customer),
        taxTreatment: spec.taxTreatment ?? "STANDARD",
        deliveryMethod: spec.deliveryMethod ?? "EMAIL",
        dispatchedAt: spec.dispatchedAt ?? null,
        dispatchChannel: spec.dispatchChannel ?? null,
        invoiceSentAt: spec.dispatchedAt ?? null,
        lastSentAt: spec.dispatchedAt ?? null,
        lastReminderLevel: spec.reminder?.level ?? 0,
        firstReminderSentAt: spec.reminder?.first ?? null,
        secondReminderSentAt: spec.reminder?.second ?? null,
        thirdReminderSentAt: spec.reminder?.third ?? null,
        items: { create: spec.lines },
      },
      include: { items: true },
    });

    return created;
  };

  const createStorno = async (
    original: InvoiceResult,
    reversed: { itemIndex: number; quantity: number }[],
    opts: { createdAt: Date; refundedAt?: Date | null; full: boolean },
  ) => {
    stornoCounter += 1;
    const createdAt = opts.createdAt;
    const refundedAt = opts.refundedAt ?? null;

    const storno = await prisma.invoice.create({
      data: {
        invoiceNumber: `STO-${createdAt.getFullYear()}-${String(stornoCounter).padStart(4, "0")}`,
        companyId: company.id,
        companySnapshotId: original.companySnapshotId,
        documentType: "STORNO",
        stornoOfId: original.id,
        status: "ISSUED",
        isPaid: false,
        createdByUserId: userId,
        createdAt,
        serviceDate: original.serviceDate,
        deliveryMethod: original.deliveryMethod,
        dispatchedAt: createdAt,
        dispatchChannel: "EMAIL",
        invoiceSentAt: createdAt,
        lastSentAt: createdAt,
        customerId: original.customerId,
        customerNumber: original.customerNumber,
        customerName: original.customerName,
        customerStreet: original.customerStreet,
        customerHouseNumber: original.customerHouseNumber,
        customerAddressSupplement: original.customerAddressSupplement,
        customerZipCode: original.customerZipCode,
        customerCity: original.customerCity,
        customerCountry: original.customerCountry,
        customerEmail: original.customerEmail,
        customerPhone: original.customerPhone,
        customerIsBusiness: original.customerIsBusiness,
        customerVatId: original.customerVatId,
        customerElectronicAddress: original.customerElectronicAddress,
        customerElectronicAddressScheme:
          original.customerElectronicAddressScheme,
        taxTreatment: original.taxTreatment,
        refundedAt,
        items: {
          create: reversed.map(({ itemIndex, quantity }) => {
            const item = original.items[itemIndex];

            return {
              description: item.description,
              quantity: -quantity,
              unitCode: item.unitCode,
              unitPrice: item.unitPrice,
              taxRate: item.taxRate,
              sourceItemId: item.id,
            };
          }),
        },
      },
    });

    if (opts.full) {
      await prisma.invoice.update({
        where: { id: original.id },
        data: { status: "CANCELLED" },
      });
    }

    return storno;
  };

  const meyerBau = customers.get("meyerbau");
  if (!meyerBau) {
    throw new Error("The Meyer Bau customer seed is missing.");
  }

  const eligibleCustomers = (date: Date) =>
    [...customers.values()].filter(
      (customer) =>
        customer.sinceDate.getTime() <= date.getTime() &&
        !(customer.key === "meyerbau" && date.getFullYear() < year2025),
    );

  const pickCustomer = (date: Date, exclude?: string): CustomerRow =>
    weightedPick(
      eligibleCustomers(date)
        .filter((customer) => customer.key !== exclude)
        .map((customer) => ({ value: customer, weight: customer.weight })),
      random,
    );

  const buildLines = (year: number, reverseCharge: boolean): LineSeed[] => {
    if (reverseCharge) {
      const service = REVERSE_CHARGE_SERVICE;
      const quantity = pick(service.quantities, random);

      return [
        {
          description: service.description,
          quantity,
          unitCode: service.unitCode,
          unitPrice: pick(service.prices, random),
          taxRate: service.taxRate,
        },
      ];
    }

    const lines: LineSeed[] = [];
    const count = random() < 0.35 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const service = pick(REGULAR_SERVICES, random);
      lines.push({
        description: service.description,
        quantity: pick(service.quantities, random),
        unitCode: service.unitCode,
        unitPrice: pick(service.prices, random),
        // A Kleinunternehmer document (§19) never carries a rate.
        taxRate: year < year2025 ? null : service.taxRate,
      });
    }

    return lines;
  };

  const deliveredAt = (createdAt: Date) =>
    new Date(
      createdAt.getTime() + (random() < 0.18 ? DAY_MS : 4 * 60 * 60 * 1000),
    );

  const allInvoices: {
    invoice: InvoiceResult;
    createdAt: Date;
    reverseCharge: boolean;
  }[] = [];

  // Monthly invoices across year-2, year-1 and every finished month of this
  // year. Everything older than ~3 months was paid; recent months alternate.
  for (const year of [year2024, year2025, currentYear]) {
    const lastMonth = year === currentYear ? now.getMonth() + 1 : 12;
    for (let month = 1; month <= lastMonth; month++) {
      const perMonth = 2 + (random() < 0.5 ? 1 : 0);
      for (let index = 0; index < perMonth; index++) {
        const day = 2 + Math.floor(random() * 23);
        const createdAt = at(year, month, day, 10 + index);
        if (createdAt.getTime() > now.getTime()) continue;

        const reverseCharge =
          year >= year2025 && month % 4 === 0 && index === 0;
        const customer = reverseCharge
          ? meyerBau
          : pickCustomer(createdAt, month % 3 === 0 ? undefined : "meyerbau");
        const lines = buildLines(year, reverseCharge);
        const delivered = deliveredAt(createdAt);
        const channel = random() < 0.18 ? "POST" : "EMAIL";

        const ageDays = (now.getTime() - createdAt.getTime()) / DAY_MS;
        const prepaid = random() < 0.12;
        const delayDays = prepaid ? 0 : pick(PAYMENT_DELAYS, random);
        const paidAt = new Date(createdAt.getTime() + delayDays * DAY_MS);
        // Invoices younger than their payment delay may still be open.
        const isPaid = prepaid || ageDays > delayDays + 1;

        const invoice = await createInvoice({
          createdAt,
          customer,
          lines,
          taxTreatment: reverseCharge ? "REVERSE_CHARGE" : "STANDARD",
          paidAt: isPaid ? paidAt : null,
          paidAtIssue: prepaid,
          paymentMethod: prepaid
            ? pickPrepaidMethod(random)
            : isPaid
              ? pickPaymentMethod(random)
              : null,
          dispatchedAt: delivered,
          dispatchChannel: channel,
          deliveryMethod: channel,
        });
        allInvoices.push({ invoice, createdAt, reverseCharge });
      }
    }
  }

  const backdate = (days: number) => new Date(now.getTime() - days * DAY_MS);

  const notDueCustomer = pickCustomer(backdate(10), "meyerbau");
  const expectedCustomer = pickCustomer(backdate(20), "meyerbau");
  const agingCustomer = pickCustomer(backdate(40), "meyerbau");

  const openInvoices = {
    notDue: await createInvoice({
      createdAt: backdate(10),
      customer: notDueCustomer,
      lines: buildLines(currentYear, false),
      dispatchedAt: backdate(10),
      dispatchChannel: "EMAIL",
      deliveryMethod: "EMAIL",
    }),
    expected: await createInvoice({
      createdAt: backdate(20),
      customer: expectedCustomer,
      lines: buildLines(currentYear, false),
      dispatchedAt: backdate(20),
      dispatchChannel: "EMAIL",
      deliveryMethod: "EMAIL",
    }),
    expectedSecond: await createInvoice({
      createdAt: backdate(22),
      customer: pickCustomer(backdate(22), "meyerbau"),
      lines: buildLines(currentYear, false),
      dispatchedAt: backdate(22),
      dispatchChannel: "POST",
      deliveryMethod: "POST",
    }),
    overdue1: await createInvoice({
      createdAt: backdate(40),
      customer: agingCustomer,
      lines: buildLines(currentYear, false),
      dispatchedAt: backdate(40),
      dispatchChannel: "EMAIL",
      deliveryMethod: "EMAIL",
    }),
    overdue2: await createInvoice({
      createdAt: backdate(75),
      customer: pickCustomer(backdate(75), "meyerbau"),
      lines: buildLines(currentYear, false),
      dispatchedAt: backdate(75),
      dispatchChannel: "POST",
      deliveryMethod: "POST",
      reminder: { level: 1, first: backdate(5) },
    }),
    overdue3: await createInvoice({
      createdAt: backdate(105),
      customer: pickCustomer(backdate(105), "meyerbau"),
      lines: buildLines(currentYear, false),
      dispatchedAt: backdate(105),
      dispatchChannel: "EMAIL",
      deliveryMethod: "EMAIL",
    }),
    overdueOver90: await createInvoice({
      createdAt: backdate(150),
      customer: pickCustomer(backdate(150), "meyerbau"),
      lines: buildLines(currentYear, false),
      dispatchedAt: backdate(150),
      dispatchChannel: "EMAIL",
      deliveryMethod: "EMAIL",
      reminder: { level: 2, first: backdate(80), second: backdate(20) },
    }),
    partialStornoOriginal: await createInvoice({
      createdAt: backdate(35),
      customer: pickCustomer(backdate(35), "meyerbau"),
      lines: [
        {
          description: "Beratung (Stunde)",
          quantity: 4,
          unitCode: "HUR",
          unitPrice: 110,
          taxRate: 19,
        },
      ],
      dispatchedAt: backdate(35),
      dispatchChannel: "EMAIL",
      deliveryMethod: "EMAIL",
    }),
  };

  // Two drafts that were never dispatched.
  await createInvoice({
    createdAt: backdate(4),
    customer: pickCustomer(backdate(4), "meyerbau"),
    lines: buildLines(currentYear, false),
    deliveryMethod: "EMAIL",
  });
  await createInvoice({
    createdAt: backdate(2),
    customer: pickCustomer(backdate(2), "meyerbau"),
    lines: buildLines(currentYear, false),
    deliveryMethod: "POST",
  });

  const findInvoice = (year: number, month: number, reverseCharge = false) =>
    allInvoices.find(
      (entry) =>
        entry.createdAt.getFullYear() === year &&
        entry.createdAt.getMonth() + 1 === month &&
        entry.reverseCharge === reverseCharge,
    );

  // A partial storno needs a line of quantity >= 2 or a second line, so the
  // original keeps something behind.
  const findPartialTarget = (year: number, month: number) =>
    allInvoices.find(
      (entry) =>
        entry.createdAt.getFullYear() === year &&
        entry.createdAt.getMonth() + 1 === month &&
        entry.invoice.status === "PAID" &&
        (entry.invoice.items.length > 1 || entry.invoice.items[0].quantity > 1),
    ) ?? findInvoice(year, month);

  // Full storno of a §19 invoice — the original is cancelled and refunded.
  const storno2024Original = findInvoice(year2024, 5);
  if (storno2024Original) {
    await createStorno(
      storno2024Original.invoice,
      storno2024Original.invoice.items.map((item, itemIndex) => ({
        itemIndex,
        quantity: item.quantity,
      })),
      {
        createdAt: at(year2024, 6, 10),
        refundedAt: at(year2024, 6, 12),
        full: true,
      },
    );
  }

  // Full storno of a VAT invoice, refunded in the same month.
  const storno2025Original = findInvoice(year2025, 2);
  if (storno2025Original) {
    await createStorno(
      storno2025Original.invoice,
      storno2025Original.invoice.items.map((item, itemIndex) => ({
        itemIndex,
        quantity: item.quantity,
      })),
      {
        createdAt: at(year2025, 3, 14),
        refundedAt: at(year2025, 3, 18),
        full: true,
      },
    );
  }

  // Partial storno of a paid invoice whose refund is still open.
  const partial2025Original = findPartialTarget(year2025, 10);
  if (partial2025Original) {
    await createStorno(
      partial2025Original.invoice,
      [{ itemIndex: 0, quantity: 1 }],
      { createdAt: at(year2025, 11, 6), full: false },
    );
  }

  // Partial storno of a paid invoice, refunded days later.
  const partial2026Original = findPartialTarget(currentYear, 3);
  if (partial2026Original) {
    await createStorno(
      partial2026Original.invoice,
      [{ itemIndex: 0, quantity: 1 }],
      {
        createdAt: at(currentYear, 4, 12),
        refundedAt: at(currentYear, 4, 15),
        full: false,
      },
    );
  }

  // Partial storno of an open receivable: it nets down what is still owed.
  await createStorno(
    openInvoices.partialStornoOriginal,
    [{ itemIndex: 0, quantity: 1 }],
    { createdAt: backdate(5), full: false },
  );

  await prisma.company.update({
    where: { id: company.id },
    data: {
      lastInvoiceNumber: invoiceCounter,
      lastStornoNumber: stornoCounter,
      lastCustomerNumber: customerCounter,
    },
  });

  const summary = await prisma.invoice.groupBy({
    by: ["documentType", "status"],
    where: { companyId: company.id },
    _count: { _all: true },
  });

  console.log(
    `Seeded ${invoiceCounter} invoices, ${stornoCounter} storons and ${customerCounter} customers (org ${org?.id ?? "-"}).`,
  );
  console.log("By type/status:", summary);
};

main()
  .then(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
