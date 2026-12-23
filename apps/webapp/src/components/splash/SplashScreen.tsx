"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

const SPLASH_Z_INDEX = 1000;

const SPLASH_TIMING = {
  breatheDuration: 3.4,
  breatheScale: 1.012,
  buildStagger: 0.15,
  connectionDuration: 0.55,
  connectionEase: "easeInOut",
  connectionFadeDuration: 0.12,
  coreDuration: 0.4,
  exitDuration: 0.3,
  logoEntranceScale: 0.96,
  logoExitDuration: 0.42,
  logoExitScale: 0,
  minimumVisibleMs: 3000,
  nodeSpring: { damping: 15, mass: 0.9, stiffness: 120 },
  nodeStartScale: 0.4,
  overlayExitDelay: 0.18,
} as const;

const NODE_STROKE_WIDTH = 25.5833;

// White mark only, mirroring the node/connector shapes in public/logo.svg.
const NODE_SHAPES = [
  {
    cx: 206,
    cy: 343.5,
    d: "M231 343.5C231 336.87 228.366 330.511 223.678 325.822C218.989 321.134 212.63 318.5 206 318.5C199.37 318.5 193.011 321.134 188.322 325.822C183.634 330.511 181 336.87 181 343.5C181 350.13 183.634 356.489 188.322 361.178C193.011 365.866 199.37 368.5 206 368.5C212.63 368.5 218.989 365.866 223.678 361.178C228.366 356.489 231 350.13 231 343.5Z",
  },
  {
    cx: 306,
    cy: 168.5,
    d: "M331 168.5C331 161.87 328.366 155.511 323.678 150.822C318.989 146.134 312.63 143.5 306 143.5C299.37 143.5 293.011 146.134 288.322 150.822C283.634 155.511 281 161.87 281 168.5C281 175.13 283.634 181.489 288.322 186.178C293.011 190.866 299.37 193.5 306 193.5C312.63 193.5 318.989 190.866 323.678 186.178C328.366 181.489 331 175.13 331 168.5Z",
  },
  {
    cx: 206,
    cy: 168.5,
    d: "M231 168.5C231 161.87 228.366 155.511 223.678 150.822C218.989 146.134 212.63 143.5 206 143.5C199.37 143.5 193.011 146.134 188.322 150.822C183.634 155.511 181 161.87 181 168.5C181 175.13 183.634 181.489 188.322 186.178C193.011 190.866 199.37 193.5 206 193.5C212.63 193.5 218.989 190.866 223.678 186.178C228.366 181.489 231 175.13 231 168.5Z",
  },
  {
    cx: 156,
    cy: 256,
    d: "M181 256C181 249.37 178.366 243.011 173.678 238.322C168.989 233.634 162.63 231 156 231C149.37 231 143.011 233.634 138.322 238.322C133.634 243.011 131 249.37 131 256C131 262.63 133.634 268.989 138.322 273.678C143.011 278.366 149.37 281 156 281C162.63 281 168.989 278.366 173.678 273.678C178.366 268.989 181 262.63 181 256Z",
  },
  {
    cx: 306,
    cy: 343.5,
    d: "M331 343.5C331 336.87 328.366 330.511 323.678 325.822C318.989 321.134 312.63 318.5 306 318.5C299.37 318.5 293.011 321.134 288.322 325.822C283.634 330.511 281 336.87 281 343.5C281 350.13 283.634 356.489 288.322 361.178C293.011 365.866 299.37 368.5 306 368.5C312.63 368.5 318.989 365.866 323.678 361.178C328.366 356.489 331 350.13 331 343.5Z",
  },
  {
    cx: 356,
    cy: 256,
    d: "M381 256C381 249.37 378.366 243.011 373.678 238.322C368.989 233.634 362.63 231 356 231C349.37 231 343.011 233.634 338.322 238.322C333.634 243.011 331 249.37 331 256C331 262.63 333.634 268.989 338.322 273.678C343.011 278.366 349.37 281 356 281C362.63 281 368.989 278.366 373.678 273.678C378.366 268.989 381 262.63 381 256Z",
  },
] as const;

// Path direction matches the build order so each stroke draws from the node
// that appeared earlier toward the node that just appeared.
const CONNECTION_PATHS = [
  "M181 256H231",
  "M355.643 256H156.357",
  "M293.5 193.5L268.5 231",
  "M306.357 168.143L205.643 343.857",
  "M306.357 343.857L205.643 168.143",
  "M231 168.5H281",
  "M281 343.5H231",
  "M343.5 281L318.5 318.5",
  "M318.5 193.5L343.5 231",
  "M168.5 231L193.5 193.5",
  "M193.5 318.5L168.5 281",
] as const;

// Centered on the mark's midpoint; radius matches the old core rect's
// half-height so the inner fill keeps the same vertical extent.
const LOGO_CORE_CIRCLE = { cx: 256, cy: 256, r: 91.0715 } as const;

// Node numbering follows the hexagon layout: 1 top-left, 2 top-right,
// 3 mid-right, 4 bottom-right, 5 bottom-left, 6 mid-left. Nodes appear in the
// order 2-5-3-6-4-1 while the three diameters (2-5, 3-6, 4-1) draw between
// each pair. The outer ring 1-2-3-4-5-6-1 draws next, then the center spokes
// and the core rect fill the inside last.
const BUILD_SEQUENCE = [
  { index: 1, kind: "node" },
  { index: 0, kind: "node" },
  { index: 3, kind: "edge" },
  { index: 5, kind: "node" },
  { index: 3, kind: "node" },
  { index: 1, kind: "edge" },
  { index: 4, kind: "node" },
  { index: 2, kind: "node" },
  { index: 4, kind: "edge" },
  { index: 5, kind: "edge" },
  { index: 8, kind: "edge" },
  { index: 7, kind: "edge" },
  { index: 6, kind: "edge" },
  { index: 10, kind: "edge" },
  { index: 9, kind: "edge" },
  { index: 2, kind: "edge" },
  { index: 0, kind: "edge" },
  { kind: "core" },
] as const;

const BUILD_TIMES = (() => {
  const node = new Map<number, number>();
  const edge = new Map<number, number>();
  let core = 0;
  let time = 0;

  for (const step of BUILD_SEQUENCE) {
    if (step.kind === "core") {
      core = time;
    } else if (step.kind === "node") {
      node.set(step.index, time);
    } else {
      edge.set(step.index, time);
    }
    time += SPLASH_TIMING.buildStagger;
  }

  return { core, edge, node };
})();

const BUILD_END_TIME =
  (BUILD_SEQUENCE.length - 1) * SPLASH_TIMING.buildStagger + SPLASH_TIMING.coreDuration;

type SplashStatus = "exiting" | "hidden" | "visible";

function SplashNode({ animated, index }: { animated: boolean; index: number }) {
  const node = NODE_SHAPES[index];
  if (!node) {
    return null;
  }

  return (
    <motion.path
      animate={{ opacity: 1, scale: 1 }}
      d={node.d}
      fill="white"
      initial={animated ? { opacity: 0, scale: SPLASH_TIMING.nodeStartScale } : false}
      stroke="white"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={NODE_STROKE_WIDTH}
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
      transition={
        animated
          ? {
              ...SPLASH_TIMING.nodeSpring,
              delay: BUILD_TIMES.node.get(index) ?? 0,
            }
          : { duration: 0 }
      }
    />
  );
}

function SplashConnection({ animated, d, index }: { animated: boolean; d: string; index: number }) {
  const delay = BUILD_TIMES.edge.get(index) ?? 0;

  return (
    <motion.path
      animate={{ opacity: 1, pathLength: 1 }}
      d={d}
      // Opacity stays 0 until the draw starts: a zero-length dash with round
      // caps would otherwise render a stray dot at the path start.
      initial={animated ? { opacity: 0, pathLength: 0 } : false}
      stroke="white"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={NODE_STROKE_WIDTH}
      transition={
        animated
          ? {
              opacity: { delay, duration: SPLASH_TIMING.connectionFadeDuration },
              pathLength: {
                delay,
                duration: SPLASH_TIMING.connectionDuration,
                ease: SPLASH_TIMING.connectionEase,
              },
            }
          : { duration: 0 }
      }
    />
  );
}

function SplashCoreCircle({ animated }: { animated: boolean }) {
  return (
    <motion.circle
      animate={{ opacity: 1, scale: 1 }}
      cx={LOGO_CORE_CIRCLE.cx}
      cy={LOGO_CORE_CIRCLE.cy}
      fill="white"
      initial={animated ? { opacity: 0, scale: SPLASH_TIMING.nodeStartScale } : false}
      r={LOGO_CORE_CIRCLE.r}
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
      transition={{
        delay: animated ? BUILD_TIMES.core : 0,
        duration: SPLASH_TIMING.coreDuration,
        ease: "easeOut",
      }}
    />
  );
}

function SplashLogoArtwork({ animated }: { animated: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="block size-full"
      fill="none"
      focusable="false"
      viewBox="0 0 512 512"
      xmlns="http://www.w3.org/2000/svg"
    >
      {NODE_SHAPES.map((node, index) => (
        <SplashNode animated={animated} index={index} key={node.d} />
      ))}
      {CONNECTION_PATHS.map((d, index) => (
        <SplashConnection animated={animated} d={d} index={index} key={d} />
      ))}
      <SplashCoreCircle animated={animated} />
    </svg>
  );
}

function SplashLogo({ animated }: { animated: boolean }) {
  return (
    <motion.div
      animate={{ opacity: 1, scale: 1 }}
      className="size-72 sm:size-96 lg:size-112"
      exit={{
        opacity: 0,
        scale: animated ? SPLASH_TIMING.logoExitScale : 1,
        transition: { duration: SPLASH_TIMING.logoExitDuration, ease: "easeIn" },
      }}
      initial={{
        opacity: 0,
        scale: animated ? SPLASH_TIMING.logoEntranceScale : 1,
      }}
      style={{ transformOrigin: "center" }}
      transition={{ duration: SPLASH_TIMING.exitDuration, ease: "easeOut" }}
    >
      <motion.div
        animate={animated ? { scale: [1, SPLASH_TIMING.breatheScale, 1] } : { scale: 1 }}
        className="size-full"
        style={{ transformOrigin: "center" }}
        transition={
          animated
            ? {
                delay: BUILD_END_TIME,
                duration: SPLASH_TIMING.breatheDuration,
                ease: "easeInOut",
                repeat: Number.POSITIVE_INFINITY,
              }
            : { duration: 0 }
        }
      >
        <SplashLogoArtwork animated={animated} />
      </motion.div>
    </motion.div>
  );
}

function useSplashStatus(isVisible: boolean) {
  const [status, setStatus] = useState<SplashStatus>(isVisible ? "visible" : "hidden");
  const [previousIsVisible, setPreviousIsVisible] = useState(isVisible);
  const shownAtRef = useRef<number | null>(null);
  const statusRef = useRef(status);

  if (isVisible !== previousIsVisible) {
    setPreviousIsVisible(isVisible);
    if (isVisible) {
      setStatus("visible");
    }
  }

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    if (isVisible) {
      shownAtRef.current ??= Date.now();
      return;
    }

    const shownAt = shownAtRef.current;
    if (shownAt === null) {
      return;
    }

    const remainingMs = Math.max(0, SPLASH_TIMING.minimumVisibleMs - (Date.now() - shownAt));
    const timeout = window.setTimeout(() => {
      shownAtRef.current = null;
      setStatus("exiting");
    }, remainingMs);

    return () => window.clearTimeout(timeout);
  }, [isVisible]);

  useEffect(() => {
    if (status === "hidden") {
      return;
    }

    const html = document.documentElement;
    const { overflow: htmlOverflow } = html.style;
    const { overflow: bodyOverflow } = document.body.style;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      html.style.overflow = htmlOverflow;
      document.body.style.overflow = bodyOverflow;
    };
  }, [status]);

  return {
    onExitComplete: () => {
      if (statusRef.current === "exiting") {
        setStatus("hidden");
      }
    },
    status,
  };
}

const GEAR_STEP_COUNT = 6;
const GEAR_FULL_TURN_DEGREES = 360;
const GEAR_STEP_DEGREES = GEAR_FULL_TURN_DEGREES / GEAR_STEP_COUNT;
const GEAR_ROTATE_S = 0.45;
const GEAR_PAUSE_S = 0.75;
const GEAR_STEP_S = GEAR_ROTATE_S + GEAR_PAUSE_S;
const GEAR_TOTAL_S = GEAR_STEP_S * GEAR_STEP_COUNT;

// Rotate quickly, then hold: [0,60,60,120,120,...,360] with matching times so
// each 60 degree move eases in and then pauses for GEAR_PAUSE_S.
const GEAR_KEYFRAMES: number[] = [0];
const GEAR_TIMES: number[] = [0];
for (let step = 1; step <= GEAR_STEP_COUNT; step += 1) {
  GEAR_KEYFRAMES.push(step * GEAR_STEP_DEGREES, step * GEAR_STEP_DEGREES);
  GEAR_TIMES.push(
    ((step - 1) * GEAR_STEP_S + GEAR_ROTATE_S) / GEAR_TOTAL_S,
    (step * GEAR_STEP_S) / GEAR_TOTAL_S,
  );
}

function SplashGearLogo({ animated }: { animated: boolean }) {
  return (
    <motion.div
      animate={animated ? { rotate: GEAR_KEYFRAMES } : { rotate: 0 }}
      className="size-full"
      style={{ transformOrigin: "center" }}
      transition={
        animated
          ? {
              duration: GEAR_TOTAL_S,
              ease: "easeInOut",
              repeat: Number.POSITIVE_INFINITY,
              times: GEAR_TIMES,
            }
          : { duration: 0 }
      }
    >
      <SplashLogoArtwork animated={false} />
    </motion.div>
  );
}

function SplashGearMark({ animated }: { animated: boolean }) {
  return (
    <motion.div
      animate={{ opacity: 1, scale: 1 }}
      className="size-72 sm:size-96 lg:size-112"
      exit={{
        opacity: 0,
        scale: animated ? SPLASH_TIMING.logoExitScale : 1,
        transition: { duration: SPLASH_TIMING.logoExitDuration, ease: "easeIn" },
      }}
      initial={{
        opacity: 0,
        scale: animated ? SPLASH_TIMING.logoEntranceScale : 1,
      }}
      style={{ transformOrigin: "center" }}
      transition={{ duration: SPLASH_TIMING.exitDuration, ease: "easeOut" }}
    >
      <SplashGearLogo animated={animated} />
    </motion.div>
  );
}

export function SplashScreen({ isVisible }: { isVisible: boolean }) {
  const reduceMotion = useReducedMotion() === true;
  const { onExitComplete, status } = useSplashStatus(isVisible);

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {status === "visible" ? (
        <motion.div
          animate={{ opacity: 1 }}
          className="bg-primary fixed inset-0 flex items-center justify-center"
          exit={{
            opacity: 0,
            transition: {
              delay: reduceMotion ? 0 : SPLASH_TIMING.overlayExitDelay,
              duration: SPLASH_TIMING.exitDuration,
              ease: "easeOut",
            },
          }}
          initial={{ opacity: 0 }}
          key="splash-screen"
          style={{ zIndex: SPLASH_Z_INDEX }}
          transition={{ duration: SPLASH_TIMING.exitDuration, ease: "easeOut" }}
        >
          <SplashLogo animated={!reduceMotion} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Variant of {@link SplashScreen}: the assembled mark rotates in 60 degree steps. */
export function SplashGearScreen({ isVisible }: { isVisible: boolean }) {
  const reduceMotion = useReducedMotion() === true;
  const { onExitComplete, status } = useSplashStatus(isVisible);

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {status === "visible" ? (
        <motion.div
          animate={{ opacity: 1 }}
          className="bg-primary fixed inset-0 flex items-center justify-center"
          exit={{
            opacity: 0,
            transition: {
              delay: reduceMotion ? 0 : SPLASH_TIMING.overlayExitDelay,
              duration: SPLASH_TIMING.exitDuration,
              ease: "easeOut",
            },
          }}
          initial={{ opacity: 0 }}
          key="splash-gear-screen"
          style={{ zIndex: SPLASH_Z_INDEX }}
          transition={{ duration: SPLASH_TIMING.exitDuration, ease: "easeOut" }}
        >
          <SplashGearMark animated={!reduceMotion} />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export { SPLASH_Z_INDEX };
