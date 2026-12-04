"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";
import {
  IS_STATIC_EXPORT,
  useNavigationContext,
  type TransitionHint,
} from "./navigation-context";

interface AppLinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  children: ReactNode;
  transitionHint?: TransitionHint;
}

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0
  );
}

/**
 * Dual-mode navigation link:
 * - In standard Next.js mode, delegates to `next/link` for prefetching & RSC transitions.
 * - In static export mode (e.g. vnext SPA hosting), uses pure client History API routing
 *   so clicks never fail on static `.txt` content-type checks or SPA fallback reloads.
 */
export function AppLink({
  href,
  children,
  onClick,
  target,
  transitionHint,
  ...rest
}: AppLinkProps) {
  const nav = useNavigationContext();
  const isInternal = href.startsWith("/");

  if (IS_STATIC_EXPORT && isInternal && (!target || target === "_self")) {
    return (
      <a
        href={href}
        target={target}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented || isModifiedClick(event)) return;
          event.preventDefault();
          nav.push(href, { transitionHint });
        }}
        {...rest}
      >
        {children}
      </a>
    );
  }

  return (
    <Link
      href={href}
      target={target}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && transitionHint !== undefined) {
          nav.setTransitionHint(transitionHint);
        }
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
