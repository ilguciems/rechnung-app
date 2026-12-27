"use client";

import { useTranslations } from "next-intl";

import type { ChartDataType } from "@/hooks";
import { MonthlyChart } from "./MonthlyChart";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "EUR",
});

const formattedValue = (value: number) => currencyFormatter.format(value || 0);

// Keeps the y axis gutter narrow without clipping five-digit amounts.
const formatAxisValue = (value: number) =>
  value >= 10_000 ? `€${Math.round(value / 1000)}k` : `€${value}`;

type RevenueChartProps = {
  title: string;
  data: ChartDataType;
  page: number;
  onPageChange: (page: number) => void;
};

export function RevenueChart({
  title,
  data,
  page,
  onPageChange,
}: RevenueChartProps) {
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

        return (
          <div className="w-full h-full min-w-0 overflow-hidden">
            <BarChart
              data={visible}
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
                name={t("paid")}
                dataKey="revenue"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
                maxBarSize={30}
                animationDuration={500}
              />
              <Bar
                name={t("open")}
                dataKey="pending"
                fill="#3b82f6"
                radius={[4, 4, 0, 0]}
                maxBarSize={30}
                animationDuration={500}
              />
            </BarChart>
          </div>
        );
      }}
    </MonthlyChart>
  );
}
