import type { ReactNode } from "react";

export function BlogCardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-[22px] min-[621px]:grid-cols-2 min-[981px]:grid-cols-3">
      {children}
    </div>
  );
}

export function BlogPostCardSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div className="aspect-[3/2] w-full animate-pulse rounded-md bg-primary-soft" />
      <div className="h-3.5 w-28 animate-pulse rounded-md bg-primary-soft" />
      <div className="h-6 w-3/4 animate-pulse rounded-md bg-primary-soft" />
      <div className="h-10 w-full animate-pulse rounded-md bg-primary-soft" />
    </div>
  );
}
