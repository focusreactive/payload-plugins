"use client";

import { useTranslation } from "@payloadcms/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation.js";
import { useEffect, useState, useTransition } from "react";

import { NAMESPACE, RANGE_PARAM } from "../constants.js";

export type RangeControlProps = { ranges: number[]; current: number; span: string };

export const RangeControl = ({ ranges, current, span }: RangeControlProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState(current);
  const text = (key: string, vars?: Record<string, number>) =>
    t(`${NAMESPACE}:${key}` as never, vars as never) as string;

  useEffect(() => setChosen(current), [current]);

  useEffect(() => {
    const root = document.documentElement;
    if (pending) {
      root.dataset.adminKitPending = "";
    } else {
      delete root.dataset.adminKitPending;
    }
    return () => {
      delete root.dataset.adminKitPending;
    };
  }, [pending]);

  const choose = (days: number) => {
    setChosen(days);
    const next = new URLSearchParams(params?.toString());
    next.set(RANGE_PARAM, String(days));
    startTransition(() => {
      router.push(`${pathname}?${next.toString()}`, { scroll: false });
    });
  };

  return (
    <div className="admin-kit-range">
      <div aria-label={text("rangeLabel")} className="admin-kit-range__segments" role="group">
        {ranges.map((days) => (
          <button
            aria-pressed={days === chosen}
            key={days}
            onClick={() => choose(days)}
            type="button"
          >
            {text("rangeDays", { days })}
          </button>
        ))}
      </div>
      <p className="admin-kit-range__span">{span}</p>
    </div>
  );
};
