"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Import this file with next/dynamic, so Recharts loads only on screens that draw a chart (design 12.4). */

export interface Series {
  key: string;
  label: string;
  /** A token from globals.css, such as "var(--chart-1)". */
  color: string;
}

interface PlotProps {
  data: Record<string, string | number>[];
  x: string;
  series: Series[];
  formatX: (value: string) => string;
  formatValue: (value: number) => string;
  /** Shorter text for the axis, such as "20K". */
  formatAxis?: (value: number) => string;
  height?: number;
}

const tick = { fill: "var(--muted)", fontSize: 12 };
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

interface TipProps extends Pick<PlotProps, "series" | "formatX" | "formatValue"> {
  active?: boolean;
  label?: string | number;
  payload?: readonly { dataKey?: unknown; value?: unknown }[];
}

function Tip({ active, label, payload, series, formatX, formatValue }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-control border border-line bg-canvas px-3 py-2 text-sm shadow-float">
      <p className="mb-1 text-muted">{formatX(String(label))}</p>
      {series.map((item) => (
        <p key={item.key} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: item.color }} />
          {series.length > 1 ? <span className="text-muted">{item.label}</span> : null}
          <span className="ml-auto pl-3 font-medium tabular-nums">{formatValue(Number(payload.find((entry) => entry.dataKey === item.key)?.value ?? 0))}</span>
        </p>
      ))}
    </div>
  );
}

const axis = { axisLine: false, tickLine: false, tick } as const;

export function AreaPlot({ data, x, series, formatX, formatValue, formatAxis = compact.format, height = 220 }: PlotProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey={x} tickFormatter={formatX} minTickGap={40} {...axis} />
        <YAxis width={44} allowDecimals={false} tickFormatter={formatAxis} tickCount={4} {...axis} />
        <Tooltip cursor={{ stroke: "var(--control-line)" }} content={(props) => <Tip active={props.active} label={props.label} payload={props.payload} {...{ series, formatX, formatValue }} />} />
        {series.map((item) => (
          <Area
            key={item.key}
            dataKey={item.key}
            type="linear"
            stroke={item.color}
            strokeWidth={2}
            strokeLinejoin="round"
            fill={item.color}
            fillOpacity={0.1}
            isAnimationActive={false}
            activeDot={{ r: 5, stroke: "var(--canvas)", strokeWidth: 2 }}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BarPlot({ data, x, series, formatX, formatValue, formatAxis = compact.format, height = 220 }: PlotProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart accessibilityLayer={false} data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="24%">
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey={x} tickFormatter={formatX} interval="preserveStartEnd" minTickGap={8} {...axis} />
        <YAxis width={44} tickFormatter={formatAxis} tickCount={4} {...axis} />
        <Tooltip cursor={{ fill: "var(--subtle)" }} content={(props) => <Tip active={props.active} label={props.label} payload={props.payload} {...{ series, formatX, formatValue }} />} />
        {series.map((item) => (
          <Bar key={item.key} dataKey={item.key} fill={item.color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
