"use client";
// https://github.com/vercel/react-transition-progress/blob/main/src/next.tsx
import { AnimatePresence, useAnimationFrame, useIsPresent, useMotionValue, useTransform } from "motion/react";
import * as m from "motion/react-m";
import type { NavigateOptions } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { formatUrl } from "next/dist/shared/lib/router/utils/format-url";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import { mergeProps, useHover, usePress } from "react-aria";
import { ezCreateContext } from "./createContext";

type ProvidedValue = {
  isLoading: boolean;
  triggerLoading: () => void;
};

const { Provider: LoadingProvider, useContext: useLoadingProvider } = ezCreateContext<ProvidedValue>(
  (P) => (props) => {
    const { children } = props;
    const [isLoading, setIsLoading] = useOptimistic(false);
    const triggerLoading = useCallback(() => {
      setIsLoading(true);
    }, [setIsLoading]);
    return <P value={{ isLoading, triggerLoading }}>{children}</P>;
  },
);

export { LoadingProvider, useLoadingProvider };

function isModifiedEvent(event: React.MouseEvent): boolean {
  const eventTarget = event.currentTarget as HTMLAnchorElement | SVGAElement;
  const target = eventTarget.getAttribute("target");
  return (
    (target && target !== "_self") ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey || // triggers resource download
    (event.nativeEvent && event.nativeEvent.which === 2)
  );
}

export type LoadableLinkProps = Omit<React.ComponentProps<typeof NextLink>, "onClick">;
export function Link({
  href,
  children,
  replace,
  scroll,
  // Default ("auto"): with partialPrefetching, links in the viewport load one reusable
  // App Shell per route (not one request per link), which is what makes navigations instant.
  prefetch,
  ref: incomingRef,
  ...rest
}: LoadableLinkProps) {
  const router = useLoadingRouter();
  const { triggerLoading } = useLoadingProvider();
  const ref = useRef<HTMLAnchorElement>(null);
  const mergedRef = useMemo(() => mergeRefs(incomingRef, ref), [incomingRef]);
  const url = typeof href === "string" ? href : formatUrl(href);
  const prefetchOnIntent = prefetch !== false;
  // Prefetch on intent imperatively. Never switch NextLink's `prefetch` prop on hover/press:
  // that gives NextLink a new ref callback, which detaches and re-attaches our ref and makes
  // Motion (MotionLink) remount the element mid-animation, freezing it at its `initial` values.
  const prefetchOnIntentNow = () => {
    if (prefetchOnIntent) router.prefetch(url, { kind: "full" });
  };
  const { hoverProps, isHovered } = useHover({ onHoverStart: prefetchOnIntentNow });
  const { pressProps, isPressed } = usePress({ ref, onPressStart: prefetchOnIntentNow });
  const onClick = (e: React.MouseEvent) => {
    if (isModifiedEvent(e)) return;
    e.preventDefault();
    startTransition(() => {
      triggerLoading();
      if (replace) {
        router.replace(url, { scroll });
      } else {
        router.push(url, { scroll });
      }
    });
  };
  const props = mergeProps(
    {
      href,
      onClick,
    },
    rest,
    pressProps,
    hoverProps,
  );
  return (
    <NextLink
      {...props}
      data-pressed={isPressed || undefined}
      data-hovered={isHovered || undefined}
      prefetch={prefetch ?? "auto"}
      ref={mergedRef}
    >
      {children}
    </NextLink>
  );
}

export function useLoadingRouter() {
  const { replace, push, ...rest } = useRouter();
  const { triggerLoading } = useLoadingProvider();
  const loadingPush = useCallback(
    (href: string, options?: NavigateOptions) => {
      startTransition(() => {
        triggerLoading();
        push(href, options);
      });
    },
    [triggerLoading, push],
  );
  const loadingReplace = useCallback(
    (href: string, options?: NavigateOptions) => {
      startTransition(() => {
        triggerLoading();
        replace(href, options);
      });
    },
    [triggerLoading, replace],
  );
  return {
    ...rest,
    push: loadingPush,
    replace: loadingReplace,
  };
}

export function LoadingRender() {
  const { isLoading } = useLoadingProvider();
  const [loadingId, setLoadingId] = useState<number | null>(null);
  useEffect(() => {
    if (!isLoading) {
      setLoadingId(null);
      return;
    }
    const timeout = setTimeout(() => {
      setLoadingId(Math.random());
    }, 150);
    return () => clearTimeout(timeout);
  }, [isLoading]);
  // return null;
  return <AnimatePresence>{loadingId !== null && <LoadingBar key={loadingId} />}</AnimatePresence>;
}

function mergeRefs<T>(...refs: (React.Ref<T> | undefined)[]): React.RefCallback<T> {
  return (value) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(value);
      else if (ref != null) ref.current = value;
    }
  };
}

export function LoadingBar() {
  const currentlyShownPercent = useMotionValue(0);
  const isPresent = useIsPresent();
  useAnimationFrame((_, delta) => {
    const easingFactor = 0.2; // Adjust this for speed
    const scaledEasingFactor = easingFactor * (delta / 1000); // Scale by delta
    currentlyShownPercent.set(
      currentlyShownPercent.get() + (1 - currentlyShownPercent.get()) * scaledEasingFactor,
    );
  });
  const value = useTransform(currentlyShownPercent, (val) => `${val * 100}%`);
  return (
    <m.div
      className="fixed top-0 left-0 z-50 h-1 bg-blue-500"
      style={{ width: isPresent ? value : undefined }}
      exit={{
        width: [null, "100%", "100%"],
        opacity: [1, 1, 0],
        transition: { duration: 0.5, times: [0, 0.8, 1] },
      }}
    />
  );
}
