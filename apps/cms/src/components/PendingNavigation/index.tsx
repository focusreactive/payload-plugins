"use client";

import { createContext, useContext, useState, useTransition } from "react";

import { cn } from "@/components/utils";
import { useRouter } from "@/lib/i18n/navigation";

interface PendingNavigationContextValue {
  isPending: boolean;
  pendingHref: string | null;
  navigate: (href: string) => void;
}

const PendingNavigationContext = createContext<PendingNavigationContextValue | null>(null);

export function PendingNavigationProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  const navigate = (href: string) => {
    setPendingHref(href);
    startTransition(() => {
      router.push(href);
    });
  };

  return (
    <PendingNavigationContext
      value={{ isPending, navigate, pendingHref: isPending ? pendingHref : null }}
    >
      {children}
    </PendingNavigationContext>
  );
}

export function usePendingNavigation(): PendingNavigationContextValue {
  const value = useContext(PendingNavigationContext);
  if (!value) {
    throw new Error("usePendingNavigation must be used within a PendingNavigationProvider");
  }
  return value;
}

export function DimWhilePending({ children }: { children: React.ReactNode }) {
  const { isPending } = usePendingNavigation();

  return (
    <div
      aria-busy={isPending}
      className={cn(
        "transition-opacity duration-200 motion-reduce:transition-none",
        isPending && "pointer-events-none opacity-50"
      )}
    >
      {children}
    </div>
  );
}
