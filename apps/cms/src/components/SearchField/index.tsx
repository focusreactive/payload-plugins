"use client";

import { Search as SearchIcon, X } from "lucide-react";
import type { FocusEvent, KeyboardEvent, Ref } from "react";

import { cn } from "@/components/utils";

interface SearchFieldProps {
  id: string;
  /** The URL parameter of the query, so the form also works before the page hydrates. */
  name: string;
  label: string;
  placeholder: string;
  value: string;
  clearLabel: string;
  showClear?: boolean;
  size?: "md" | "lg";
  inert?: boolean;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
  onClear: () => void;
  onSubmit: () => void;
  onEscape?: () => void;
  onBlur?: (event: FocusEvent<HTMLFormElement>) => void;
}

const sizeClassName = {
  lg: { form: "h-14 gap-3 pl-5 pr-2.5 text-[1.15rem]", icon: "size-5" },
  md: { form: "h-10 gap-2.5 pl-4 pr-2 text-[1.05rem]", icon: "size-[17px]" },
};

export function SearchField({
  id,
  name,
  label,
  placeholder,
  value,
  clearLabel,
  showClear = value.length > 0,
  size = "md",
  inert,
  className,
  inputRef,
  onChange,
  onClear,
  onSubmit,
  onEscape,
  onBlur,
}: SearchFieldProps) {
  const sizes = sizeClassName[size];

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape") {
      return;
    }
    event.preventDefault();
    if (value) {
      onClear();
    } else {
      onEscape?.();
    }
  };

  return (
    <form
      className={cn(
        "flex items-center rounded-pill border border-border-strong bg-transparent overflow-hidden",
        "transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none",
        "focus-within:border-white-40 focus-within:shadow-glow-tab",
        sizes.form,
        className
      )}
      inert={inert}
      onBlur={onBlur}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      role="search"
    >
      <SearchIcon aria-hidden className={cn("flex-none text-muted-foreground", sizes.icon)} />

      <label className="sr-only" htmlFor={id}>
        {label}
      </label>

      <input
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className={cn(
          "h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground",
          "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
        )}
        enterKeyHint="search"
        id={id}
        name={name}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        ref={inputRef}
        spellCheck={false}
        type="search"
        value={value}
      />

      {showClear && (
        <button
          aria-label={clearLabel}
          className={cn(
            "flex-none cursor-pointer rounded-pill bg-surface-muted p-0.75 text-foreground",
            "transition-colors hover:bg-border-strong motion-reduce:transition-none",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          )}
          onClick={onClear}
          type="button"
        >
          <X aria-hidden className={sizes.icon} />
        </button>
      )}
    </form>
  );
}
