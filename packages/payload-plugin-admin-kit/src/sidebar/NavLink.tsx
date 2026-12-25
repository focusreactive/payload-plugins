"use client";

import type { ComponentProps, MouseEvent } from "react";

import { Link, PlainLink } from "../payload-compat.client";

export const opensElsewhere = (event: MouseEvent) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

type NavLinkProps = ComponentProps<"a"> & { href: string; fullLoad?: boolean };

export const NavLink = ({ fullLoad = false, onClick, ...link }: NavLinkProps) => {
  if (link["aria-current"] === "page") {
    const stay = (event: MouseEvent<HTMLAnchorElement>) => {
      if (!opensElsewhere(event)) {
        event.preventDefault();
        onClick?.(event);
      }
    };
    return <PlainLink {...link} onClick={stay} />;
  }
  return fullLoad ? (
    <PlainLink {...link} onClick={onClick} />
  ) : (
    <Link prefetch={false} {...link} onClick={onClick} />
  );
};
