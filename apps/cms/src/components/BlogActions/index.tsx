"use client";

import { blogHref } from "@/app/(frontend)/[locale]/blog/_components/BlogPageContent/utils/blogHref";
import { usePendingNavigation } from "@/components/PendingNavigation";
import { SearchField } from "@/components/SearchField";
import { useDebouncedQuery } from "@/components/SearchField/useDebouncedQuery";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "../utils";
import { FilterChips } from "./FilterChips";
import { SearchTrigger } from "./SearchTrigger";

interface BlogActionsProps {
  categories: {
    title: string;
    slug: string;
  }[];
  placeholder: string;
  activeCategory?: string;
  initialQuery?: string;
}

export function BlogActions({
  categories,
  placeholder,
  activeCategory,
  initialQuery,
}: BlogActionsProps) {
  const t = useTranslations("blog.search");
  const { navigate } = usePendingNavigation();

  const [open, setOpen] = useState(Boolean(initialQuery));
  const inputRef = useRef<HTMLInputElement>(null);
  const { value, change, submit, clear } = useDebouncedQuery(initialQuery ?? "", (query) =>
    navigate(blogHref({ category: activeCategory, q: query }))
  );

  const close = () => {
    setOpen(false);
    inputRef.current?.blur();
  };

  const onClear = () => {
    if (!value) {
      close();
      return;
    }
    clear();
    inputRef.current?.focus();
  };

  const onBlur = (event: React.FocusEvent<HTMLFormElement>) => {
    if (value.trim()) {
      return;
    }
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    setOpen(false);
  };

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  return (
    <div className="flex flex-col items-center mt-12 py-2">
      <div className={cn("flex sm:justify-center gap-5 mb-3")}>
        <FilterChips categories={categories} activeCategory={activeCategory} query={value} />

        <SearchTrigger label={t("open")} open={() => setOpen(true)} isHidden={open} />
      </div>

      <SearchField
        className={cn(
          "transition-[width,opacity,border-color,box-shadow] duration-300 ease-out",
          open ? "w-full sm:w-[min(420px,100%)] opacity-100" : "w-10 border-transparent opacity-0"
        )}
        clearLabel={value ? t("clear") : t("close")}
        id="blog-search-input"
        inert={!open}
        inputRef={inputRef}
        label={t("label")}
        name="q"
        onBlur={onBlur}
        onChange={change}
        onClear={onClear}
        onEscape={close}
        onSubmit={submit}
        placeholder={placeholder}
        showClear
        value={value}
      />
    </div>
  );
}
