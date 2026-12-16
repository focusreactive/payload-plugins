"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { usePendingNavigation } from "@/components/PendingNavigation";
import { SearchField } from "@/components/SearchField";
import { useDebouncedQuery } from "@/components/SearchField/useDebouncedQuery";
import { usePathname } from "@/lib/i18n/navigation";

export function SiteSearch({ initialQuery }: { initialQuery: string }) {
  const t = useTranslations("search");
  const pathname = usePathname();
  const { navigate } = usePendingNavigation();
  const inputRef = useRef<HTMLInputElement>(null);
  const { value, change, submit, clear } = useDebouncedQuery(initialQuery, (query) =>
    navigate(query ? `${pathname}?${new URLSearchParams({ query })}` : pathname)
  );

  useEffect(() => {
    const input = inputRef.current;
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  }, []);

  return (
    <SearchField
      className="mx-auto mt-10 w-full max-w-[640px]"
      clearLabel={t("clear")}
      id="site-search-input"
      inputRef={inputRef}
      label={t("label")}
      name="query"
      onChange={change}
      onClear={() => {
        clear();
        inputRef.current?.focus();
      }}
      onSubmit={submit}
      placeholder={t("placeholder")}
      size="lg"
      value={value}
    />
  );
}
