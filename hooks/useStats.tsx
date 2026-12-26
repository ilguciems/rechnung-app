import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ROUTES } from "@/lib/api-routes";
import { AGING_BUCKETS } from "@/lib/receivables-aging";
import { DEFAULT_STATS_RANGE, type StatsRange } from "@/lib/stats-range";

const chartDataSchema = z.array(
  z.object({
    monthKey: z.string(),
    month: z.string(),
    pending: z.number(),
    revenue: z.number(),
  }),
);

const cashFlowSchema = z.array(
  z.object({
    monthKey: z.string(),
    month: z.string(),
    billed: z.number(),
    received: z.number(),
    refunded: z.number(),
  }),
);

const agingSchema = z.array(
  z.object({
    bucket: z.enum(AGING_BUCKETS),
    amount: z.number(),
  }),
);

const paymentMethodSchema = z.object({
  method: z.string().nullable(),
  amount: z.number(),
  count: z.number(),
  share: z.number(),
});

const paymentMethodsSchema = z.array(paymentMethodSchema);

const deliverySchema = z.object({
  email: z.number(),
  post: z.number(),
  eInvoice: z.number(),
});

const customerTypeSchema = z.object({
  type: z.enum(["business", "private"]),
  amount: z.number(),
  count: z.number(),
  share: z.number(),
});

const customerTypesSchema = z.array(customerTypeSchema);

const customerBaseSchema = z.object({
  newCustomers: z.number(),
  returningCustomers: z.number(),
});

const topCustomerSchema = z.object({
  customerId: z.string().nullable(),
  name: z.string(),
  amount: z.number(),
  count: z.number(),
  share: z.number(),
});

const topCustomersSchema = z.array(topCustomerSchema);

const vatBreakdownSchema = z.array(
  z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("rate"),
      rate: z.number(),
      net: z.number(),
      vat: z.number(),
    }),
    z.object({
      kind: z.literal("reverseCharge"),
      net: z.number(),
      vat: z.number(),
    }),
    z.object({
      kind: z.literal("smallBusiness"),
      net: z.number(),
      vat: z.number(),
    }),
  ]),
);

const statsDataSchema = z.object({
  overdueAmount: z.number(),
  pendingAmount: z.number(),
  totalRevenue: z.number(),
  expectedNext14Days: z.number(),
  cancelledAmount: z.number(),
  cancelledCount: z.number(),
  invoiceCount: z.number(),
  averageInvoice: z.number(),
  averagePaymentDays: z.number().nullable(),
});

const statsSchema = z.object({
  chartData: chartDataSchema,
  cashFlow: cashFlowSchema,
  paymentMethods: paymentMethodsSchema,
  delivery: deliverySchema,
  vatBreakdown: vatBreakdownSchema,
  topCustomers: topCustomersSchema,
  customerTypes: customerTypesSchema,
  customerBase: customerBaseSchema,
  aging: agingSchema,
  stats: statsDataSchema,
});

export type StatsType = z.infer<typeof statsSchema>;
export type ChartDataType = z.infer<typeof chartDataSchema>;
export type CashFlowDataType = z.infer<typeof cashFlowSchema>;
export type PaymentMethodRowType = z.infer<typeof paymentMethodSchema>;
export type PaymentMethodsDataType = z.infer<typeof paymentMethodsSchema>;
export type DeliveryDataType = z.infer<typeof deliverySchema>;
export type VatBreakdownRowType = z.infer<typeof vatBreakdownSchema>[number];
export type VatBreakdownDataType = z.infer<typeof vatBreakdownSchema>;
export type TopCustomerType = z.infer<typeof topCustomerSchema>;
export type TopCustomersDataType = z.infer<typeof topCustomersSchema>;
export type CustomerTypeRowType = z.infer<typeof customerTypeSchema>;
export type CustomerTypesDataType = z.infer<typeof customerTypesSchema>;
export type CustomerBaseDataType = z.infer<typeof customerBaseSchema>;
export type AgingDataType = z.infer<typeof agingSchema>;

export const useStats = (range: StatsRange = DEFAULT_STATS_RANGE) => {
  return useQuery<StatsType, Error>({
    queryKey: ["organization-stats", range],
    queryFn: async () => {
      const res = await fetch(ROUTES.ORGANIZATION_STATS(range));
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Laden");
      }
      return res.json();
    },
    // Switching the range keeps the previous numbers and chart visible instead
    // of replacing the whole dashboard with a skeleton.
    placeholderData: (prev) => prev,
    staleTime: 1000 * 60 * 5,
  });
};
