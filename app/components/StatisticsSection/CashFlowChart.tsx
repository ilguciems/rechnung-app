"use client";

import { useTranslations } from "next-intl";

import type { CashFlowDataType } from "@/hooks";
import { MonthlyChart } from "./MonthlyChart";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formattedValue = (value: number) => currencyFormatter.format(value || 0);

const formatAxisValue = (value: number) => {
  const sign = value < 0 ? "-" : "";
  const absolute = Math.abs(value);

  return absolute >= 10_000
    ? `${sign}€${Math.round(absolute / 1000)}k`
    : `${sign}€${absolute}`;
};

const BILLED_COLOR = "#9ca3af";
const RECEIVED_COLOR = "#10b981";
const REFUNDED_COLOR = "#ef4444";

type CashFlowChartProps = {
  title: string;
  data: CashFlowDataType;
  page: number;
  onPageChange: (page: number) => void;
};

export function CashFlowChart({
  title,
  data,
  page,
  onPageChange,
}: CashFlowChartProps) {
  const t = useTranslations("organization.statistics");

  return (
    <MonthlyChart
      title={title}
      data={data}
      page={page}
      onPageChange={onPageChange}
    >
      {(recharts, dark, visible) => {
        const { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } =
          recharts;
        // Refunds left the account, so they sit below the zero line.
        const rows = visible.map((month) => ({
          ...month,
          refunded: -month.refunded,
        }));

        return (
          <div className="w-full h-full min-w-0 overflow-hidden">
            <BarChart
              data={rows}
              width="100%"
              height="100%"
              responsive
              margin={{ top: 5, right: 16, left: 0, bottom: 5 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={dark ? "#374151" : "#f0f0f0"}
              />
              <XAxis
                dataKey="month"
                axisLine={false}
                tickLine={false}
                interval={0}
                tickFormatter={(value: string) => value.slice(0, 3)}
                tick={{ fill: "#9ca3af", fontSize: 11 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={48}
                tickMargin={6}
                tick={{ fill: "#9ca3af", fontSize: 11 }}
                tickFormatter={formatAxisValue}
              />
              <Tooltip
                cursor={{ fill: dark ? "#374151" : "#f9fafb" }}
                formatter={(value) => formattedValue(value as number)}
                contentStyle={{
                  backgroundColor: dark ? "#374151" : "#f9fafb",
                  borderRadius: "12px",
                  border: "none",
                  boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                }}
              />
              <Legend iconType="circle" />
              <Bar
                name={t("billed")}
                dataKey="billed"
                fill={BILLED_COLOR}
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                animationDuration={500}
              />
              <Bar
                name={t("received")}
                dataKey="received"
                fill={RECEIVED_COLOR}
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                animationDuration={500}
              />
              <Bar
                name={t("refunded")}
                dataKey="refunded"
                fill={REFUNDED_COLOR}
                radius={[0, 0, 4, 4]}
                maxBarSize={22}
                animationDuration={500}
              />
            </BarChart>
          </div>
        );
      }}
    </MonthlyChart>
  );
}
