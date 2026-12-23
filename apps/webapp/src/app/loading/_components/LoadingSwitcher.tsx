"use client";

import { useEffect, useState } from "react";
import { SPLASH_Z_INDEX, SplashGearScreen, SplashScreen } from "@/components/splash/SplashScreen";

const VISIBLE_MS = 3400;
const HIDDEN_MS = 800;
const INACTIVE_BUTTON_OPACITY = 0.7;

const VARIANTS = [
  { label: "Build", value: "build" },
  { label: "Gear", value: "gear" },
] as const;

type SplashVariant = (typeof VARIANTS)[number]["value"];

export function LoadingSwitcher() {
  const [isVisible, setIsVisible] = useState(true);
  const [variant, setVariant] = useState<SplashVariant>("build");

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setIsVisible((visible) => !visible),
      isVisible ? VISIBLE_MS : HIDDEN_MS,
    );

    return () => window.clearTimeout(timeout);
  }, [isVisible]);

  return (
    <>
      <div
        className="fixed bottom-4 left-1/2 flex -translate-x-1/2 gap-2"
        style={{ zIndex: SPLASH_Z_INDEX + 1 }}
      >
        {VARIANTS.map(({ label, value }) => (
          <button
            className="rounded-md px-3 py-1.5 text-sm"
            key={value}
            onClick={() => setVariant(value)}
            style={{
              backgroundColor: variant === value ? "var(--mantine-color-white)" : "transparent",
              color:
                variant === value ? "var(--mantine-color-dark-9)" : "var(--mantine-color-white)",
              opacity: variant === value ? 1 : INACTIVE_BUTTON_OPACITY,
            }}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      {variant === "gear" ? (
        <SplashGearScreen isVisible={isVisible} />
      ) : (
        <SplashScreen isVisible={isVisible} />
      )}
    </>
  );
}
