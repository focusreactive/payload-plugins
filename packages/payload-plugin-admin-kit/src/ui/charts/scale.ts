import { DAY } from "../../constants";
import type { Bucket } from "../../types";

export const niceScale = (max: number): { top: number; ticks: number[] } => {
  const step = Math.max(1, Math.ceil(max / 4));
  return { top: step * 4, ticks: [0, 1, 2, 3, 4].map((index) => index * step) };
};

const utcDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

export const dayLabel = (date: Date, locale: string) =>
  new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(date);

export const bucketLabel = (start: string, bucket: Bucket, locale: string, until?: string) => {
  const from = utcDay(start);
  if (bucket === "day") {
    return dayLabel(from, locale);
  }
  const end = Math.min(from.getTime() + 6 * DAY, until ? utcDay(until).getTime() - DAY : Infinity);
  return `${dayLabel(from, locale)} – ${dayLabel(new Date(end), locale)}`;
};

export const formatNumber = (value: number, locale: string) =>
  new Intl.NumberFormat(locale).format(value);

export const spread = (count: number, index: number) =>
  count <= 1 ? 50 : (index / (count - 1)) * 100;

const MAX_MARKS = 5;

export const axisMarks = (count: number) => {
  const last = count - 1;
  const step = Math.max(1, Math.ceil(last / (MAX_MARKS - 1)));
  return Array.from({ length: count }, (_, index) => index).filter(
    (index) => (last - index) % step === 0
  );
};
