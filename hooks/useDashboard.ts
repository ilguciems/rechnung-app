"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ROUTES } from "@/lib/api-routes";

const overdueInvoiceSchema = z.object({
  id: z.string(),
  invoiceNumber: z.string(),
  customerNumber: z.string().nullable(),
  customerName: z.string(),
  createdAt: z.string(),
  total: z.number(),
});

const recentInvoiceSchema = z.object({
  id: z.string(),
  invoiceNumber: z.string(),
  customerNumber: z.string().nullable(),
  customerName: z.string(),
  createdAt: z.string(),
  total: z.number(),
  documentType: z.enum(["INVOICE", "STORNO"]),
  status: z.enum(["OPEN", "PAID", "ISSUED", "CANCELLED"]),
  refundedAt: z.string().nullable(),
  overdue: z.boolean(),
  refundPending: z.boolean(),
});

const dashboardSchema = z.object({
  summary: z.object({
    openAmount: z.number(),
    openCount: z.number(),
    overdueAmount: z.number(),
    overdueCount: z.number(),
    draftCount: z.number(),
    refundPendingAmount: z.number(),
    refundPendingCount: z.number(),
  }),
  overdue: z.array(overdueInvoiceSchema),
  recent: z.array(recentInvoiceSchema),
});

export type DashboardData = z.infer<typeof dashboardSchema>;
export type DashboardOverdueInvoice = z.infer<typeof overdueInvoiceSchema>;
export type DashboardRecentInvoice = z.infer<typeof recentInvoiceSchema>;

export const useDashboard = () => {
  return useQuery<DashboardData, Error>({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const res = await fetch(ROUTES.DASHBOARD);
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Fehler beim Laden");
      }
      return dashboardSchema.parse(await res.json());
    },
    staleTime: 1000 * 60,
  });
};
