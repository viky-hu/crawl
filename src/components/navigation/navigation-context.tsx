"use client";

import {
  usePathname as useNextPathname,
  useRouter as useNextRouter,
  useSearchParams as useNextSearchParams,
} from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const IS_STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export type TransitionHint = "from-entrance" | null;

export interface NavigateOptions {
  scroll?: boolean;
  transitionHint?: TransitionHint;
}

interface NavigationContextValue {
  isStaticMode: boolean;
  ready: boolean;
  pathname: string;
  search: string;
  transitionHint: TransitionHint;
  setTransitionHint: (hint: TransitionHint) => void;
  consumeTransitionHint: () => TransitionHint;
  push: (href: string, options?: NavigateOptions) => void;
  replace: (href: string, options?: NavigateOptions) => void;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function normalizePathname(raw: string): string {
  if (!raw) return "/";
  const clean = raw.split("?")[0]?.split("#")[0] ?? "/";
  if (clean === "/") return "/";
  return clean.endsWith("/") ? clean.slice(0, -1) || "/" : clean;
}

function parseHref(href: string): { pathname: string; search: string; url: string } {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost";
  const parsed = new URL(href, origin);
  const pathname = normalizePathname(parsed.pathname);
  const search = parsed.search.startsWith("?")
    ? parsed.search.slice(1)
    : parsed.search;
  const url = `${pathname}${search ? `?${search}` : ""}${parsed.hash || ""}`;
  return { pathname, search, url };
}

export function NavigationProvider({ children }: { children: ReactNode }) {
  const nextPathname = useNextPathname();
  const nextRouter = useNextRouter();

  const [ready, setReady] = useState(!IS_STATIC_EXPORT);
  const [staticLocation, setStaticLocation] = useState<{
    pathname: string;
    search: string;
  }>({
    pathname: "/",
    search: "",
  });
  const [transitionHint, setTransitionHint] = useState<TransitionHint>(null);

  useEffect(() => {
    if (!IS_STATIC_EXPORT) return;

    const syncFromWindow = () => {
      const nextPath = normalizePathname(window.location.pathname);
      const nextSearch = window.location.search.startsWith("?")
        ? window.location.search.slice(1)
        : window.location.search;
      setStaticLocation({ pathname: nextPath, search: nextSearch });
      setReady(true);
    };

    syncFromWindow();
    window.addEventListener("popstate", syncFromWindow);
    return () => window.removeEventListener("popstate", syncFromWindow);
  }, []);

  const push = useCallback(
    (href: string, options?: NavigateOptions) => {
      if (options?.transitionHint !== undefined) {
        setTransitionHint(options.transitionHint);
      }

      if (IS_STATIC_EXPORT && typeof window !== "undefined") {
        const parsed = parseHref(href);
        window.history.pushState(null, "", parsed.url);
        setStaticLocation({ pathname: parsed.pathname, search: parsed.search });
        return;
      }

      nextRouter.push(href, { scroll: options?.scroll });
    },
    [nextRouter]
  );

  const replace = useCallback(
    (href: string, options?: NavigateOptions) => {
      if (options?.transitionHint !== undefined) {
        setTransitionHint(options.transitionHint);
      }

      if (IS_STATIC_EXPORT && typeof window !== "undefined") {
        const parsed = parseHref(href);
        window.history.replaceState(null, "", parsed.url);
        setStaticLocation({ pathname: parsed.pathname, search: parsed.search });
        return;
      }

      nextRouter.replace(href, { scroll: options?.scroll ?? false });
    },
    [nextRouter]
  );

  const consumeTransitionHint = useCallback((): TransitionHint => {
    const current = transitionHint;
    if (current !== null) {
      setTransitionHint(null);
    }
    return current;
  }, [transitionHint]);

  const value = useMemo<NavigationContextValue>(() => {
    const pathname = IS_STATIC_EXPORT
      ? staticLocation.pathname
      : normalizePathname(nextPathname || "/");
    return {
      isStaticMode: IS_STATIC_EXPORT,
      ready,
      pathname,
      search: staticLocation.search,
      transitionHint,
      setTransitionHint,
      consumeTransitionHint,
      push,
      replace,
    };
  }, [
    ready,
    staticLocation.pathname,
    staticLocation.search,
    nextPathname,
    transitionHint,
    consumeTransitionHint,
    push,
    replace,
  ]);

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigationContext(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error("useNavigationContext must be used inside NavigationProvider");
  }
  return ctx;
}

export function useAppPathname(): string {
  return useNavigationContext().pathname;
}

export function useAppRouter() {
  const { push, replace } = useNavigationContext();
  return useMemo(() => ({ push, replace }), [push, replace]);
}

export function useAppSearchParams(): URLSearchParams {
  const nextParams = useNextSearchParams();
  const { isStaticMode, search } = useNavigationContext();
  return useMemo(() => {
    if (isStaticMode) {
      return new URLSearchParams(search);
    }
    return new URLSearchParams(nextParams.toString());
  }, [isStaticMode, search, nextParams]);
}
