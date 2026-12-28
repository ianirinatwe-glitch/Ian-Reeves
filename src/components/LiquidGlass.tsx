/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from "react";
import { motion, useReducedMotion, AnimatePresence } from "motion/react";

export const SILK_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * SpatialGlassCard:
 * Renders a Liquid Glass card with restrained 3D perspective tilt and dynamic
 * pointer-tracked internal specular refraction sheen. Respects reduced motion.
 */
interface SpatialGlassCardProps {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "dark" | "floating";
  className?: string;
  onClick?: () => void;
  tiltStrength?: number; // degrees, restrained by default
  enableTilt?: boolean;
  id?: string;
}

export const SpatialGlassCard: React.FC<SpatialGlassCardProps> = ({
  children,
  variant = "secondary",
  className = "",
  onClick,
  tiltStrength = 2.4,
  enableTilt = true,
  id,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const [transformState, setTransformState] = useState({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 30,
    hovered: false,
  });

  const variantClass =
    variant === "primary"
      ? "liquid-glass-primary"
      : variant === "dark"
      ? "liquid-glass-dark"
      : variant === "floating"
      ? "liquid-glass-floating"
      : "liquid-glass-secondary";

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || !enableTilt || e.pointerType === "touch") return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const nx = (e.clientX - rect.left) / rect.width;  // 0..1
    const ny = (e.clientY - rect.top) / rect.height;  // 0..1
    const rx = (0.5 - ny) * (tiltStrength * 2);
    const ry = (nx - 0.5) * (tiltStrength * 2);

    setTransformState({
      rx,
      ry,
      gx: nx * 100,
      gy: ny * 100,
      hovered: true,
    });
  };

  const handlePointerLeave = () => {
    setTransformState((prev) => ({
      ...prev,
      rx: 0,
      ry: 0,
      hovered: false,
    }));
  };

  return (
    <div
      id={id}
      ref={cardRef}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform:
          !prefersReduced && enableTilt && transformState.hovered
            ? `perspective(1100px) rotateX(${transformState.rx.toFixed(2)}deg) rotateY(${transformState.ry.toFixed(2)}deg) translateZ(3px)`
            : "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)",
        transition: transformState.hovered
          ? "transform 0.14s cubic-bezier(0.22, 1, 0.36, 1)"
          : "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={`${variantClass} relative overflow-hidden ${className}`}
    >
      {/* Dynamic Liquid Glass Specular Refraction Sheen */}
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: transformState.hovered ? 1 : 0,
            background: `radial-gradient(280px circle at ${transformState.gx}% ${transformState.gy}%, rgba(186, 230, 253, 0.11), rgba(212, 196, 174, 0.04) 40%, transparent 72%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

/**
 * FollowText:
 * Selected titles and telemetry labels subtly respond to pointer proximity
 * with damped micro-displacement.
 */
interface FollowTextProps {
  children: React.ReactNode;
  className?: string;
  strength?: number;
  as?: "div" | "span" | "h1" | "h2" | "h3";
}

export const FollowText: React.FC<FollowTextProps> = ({
  children,
  className = "",
  strength = 4,
  as = "div",
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handlePointerMove = (e: React.PointerEvent) => {
    if (prefersReduced || e.pointerType === "touch") return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    setOffset({
      x: Math.max(-strength, Math.min(strength, nx * strength)),
      y: Math.max(-strength, Math.min(strength, ny * strength)),
    });
  };

  const handlePointerLeave = () => setOffset({ x: 0, y: 0 });

  const Component = as as any;

  return (
    <Component
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={className}
      style={{
        transform: prefersReduced
          ? undefined
          : `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0)`,
        transition: "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
        willChange: "transform",
      }}
    >
      {children}
    </Component>
  );
};

/**
 * SilkPageTransition:
 * Silk Page + Depth transition wrapper for switching major application sections
 * and module tabs without jarring layout snaps.
 */
interface SilkPageTransitionProps {
  sectionKey: string;
  children: React.ReactNode;
  className?: string;
}

export const SilkPageTransition: React.FC<SilkPageTransitionProps> = ({
  sectionKey,
  children,
  className = "",
}) => {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={sectionKey}
        initial={
          prefersReduced
            ? { opacity: 0 }
            : { opacity: 0, y: 10, scale: 0.992 }
        }
        animate={
          prefersReduced
            ? { opacity: 1 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        exit={
          prefersReduced
            ? { opacity: 0 }
            : { opacity: 0, y: -8, scale: 0.994 }
        }
        transition={{ duration: prefersReduced ? 0.14 : 0.34, ease: SILK_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

/**
 * GlassShatterSurface:
 * Wraps dismissible floating alerts/overlays with a crisp geometric glass-shard
 * fragmentation transition when dismissed. Falls back to clean opacity fade
 * under `prefers-reduced-motion`.
 */
interface GlassShatterSurfaceProps {
  visible: boolean;
  onExited?: () => void;
  children: React.ReactNode;
  className?: string;
}

const SHARD_CLIP_PATHS = [
  "polygon(0% 0%, 38% 0%, 26% 52%, 0% 45%)",
  "polygon(38% 0%, 72% 0%, 58% 48%, 26% 52%)",
  "polygon(72% 0%, 100% 0%, 100% 46%, 58% 48%)",
  "polygon(0% 45%, 26% 52%, 34% 100%, 0% 100%)",
  "polygon(26% 52%, 58% 48%, 68% 100%, 34% 100%)",
  "polygon(58% 48%, 100% 46%, 100% 100%, 68% 100%)",
];

const SHARD_VECTORS = [
  { x: -22, y: -18, r: -11 },
  { x: 4, y: -24, r: 7 },
  { x: 24, y: -16, r: 13 },
  { x: -24, y: 20, r: 10 },
  { x: 2, y: 24, r: -8 },
  { x: 24, y: 18, r: -12 },
];

export const GlassShatterSurface: React.FC<GlassShatterSurfaceProps> = ({
  visible,
  onExited,
  children,
  className = "",
}) => {
  const prefersReduced = useReducedMotion();
  const [shattering, setShattering] = useState(false);
  const prevVisibleRef = useRef(visible);

  // Trigger brief shatter visual only when transitioning from visible -> hidden
  React.useEffect(() => {
    const wasVisible = prevVisibleRef.current;
    prevVisibleRef.current = visible;

    if (!visible && wasVisible) {
      if (prefersReduced) {
        onExited?.();
        return;
      }
      setShattering(true);
      const t = setTimeout(() => {
        setShattering(false);
        onExited?.();
      }, 360);
      return () => clearTimeout(t);
    } else if (visible) {
      setShattering(false);
    }
  }, [visible, prefersReduced, onExited]);

  if (!visible && !shattering) return null;

  return (
    <div className={`relative ${className}`}>
      {/* Intact Glass Content */}
      <motion.div
        animate={
          visible
            ? { opacity: 1, scale: 1, y: 0 }
            : { opacity: 0, scale: 0.96, y: 4 }
        }
        transition={{ duration: 0.22, ease: SILK_EASE }}
      >
        {children}
      </motion.div>

      {/* Subtle Glass Shatter Fragmentation Overlay on Dismiss */}
      {shattering && !prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible z-30"
        >
          {SHARD_CLIP_PATHS.map((clip, i) => {
            const vec = SHARD_VECTORS[i];
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0.72, x: 0, y: 0, rotate: 0, scale: 1 }}
                animate={{
                  opacity: 0,
                  x: vec.x,
                  y: vec.y,
                  rotate: vec.r,
                  scale: 0.86,
                }}
                transition={{ duration: 0.34, ease: SILK_EASE }}
                style={{
                  clipPath: clip,
                  WebkitClipPath: clip,
                }}
                className="absolute inset-0 rounded-xl border border-sky-200/35 bg-gradient-to-br from-sky-200/20 via-white/10 to-transparent"
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
