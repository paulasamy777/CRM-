"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/feedback";

export { ChartCard, Legend, type ChartTable } from "./ChartCard";
export { StatCard } from "./StatCard";

const loading = () => <Skeleton className="h-[220px]" />;
export const AreaPlot = dynamic(() => import("./plots").then((plots) => plots.AreaPlot), { ssr: false, loading });
export const BarPlot = dynamic(() => import("./plots").then((plots) => plots.BarPlot), { ssr: false, loading });
