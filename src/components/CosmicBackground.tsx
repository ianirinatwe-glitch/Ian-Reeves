import React, { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
  color: string;
  speedMultiplier: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
}

interface CosmicBackgroundProps {
  warpActive?: boolean;
  gridIntensity?: number; // 0 to 1
  starColor?: string; // hex or rgb
  interactive?: boolean;
}

export function CosmicBackground({
  warpActive = false,
  gridIntensity = 0.4,
  starColor = "#7DD3FC",
  interactive = true,
}: CosmicBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: -1000, y: -1000, active: false });
  const warpFactor = useRef<number>(1);
  const targetWarpFactor = useRef<number>(1);

  useEffect(() => {
    targetWarpFactor.current = warpActive ? 32 : 1;
  }, [warpActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    let animationFrameId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const starCount = 160;
    const stars: Star[] = [];
    const colors = [
      "#F8FAFC",
      starColor,
      "#BAE6FD",
      "#94A3B8",
      "#D4C4AE",
      "#7DD3FC",
    ];

    for (let i = 0; i < starCount; i++) {
      stars.push({
        x: Math.random() * width - width / 2,
        y: Math.random() * height - height / 2,
        z: Math.random() * 1000 + 10,
        size: Math.random() * 1.4 + 0.4,
        color: colors[Math.floor(Math.random() * colors.length)],
        speedMultiplier: Math.random() * 0.35 + 0.75,
      });
    }

    const exhaustParticles: Particle[] = [];
    let scanLineY = 0;
    const scanSpeed = 0.9;

    const drawFrame = (animateStep: boolean) => {
      ctx.fillStyle = "#06080D";
      ctx.fillRect(0, 0, width, height);

      if (animateStep) {
        warpFactor.current +=
          (targetWarpFactor.current - warpFactor.current) * 0.08;
      }

      // Subtle spatial engineering coordinate grid
      if (gridIntensity > 0) {
        ctx.strokeStyle = `rgba(125, 211, 252, ${gridIntensity * 0.045})`;
        ctx.lineWidth = 1;
        const gridSize = 84;

        for (let x = 0; x < width; x += gridSize) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }

        for (let y = 0; y < height; y += gridSize) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }

        if (animateStep) {
          scanLineY = (scanLineY + scanSpeed) % height;
          const scanGradient = ctx.createLinearGradient(
            0,
            scanLineY - 120,
            0,
            scanLineY
          );
          scanGradient.addColorStop(0, "transparent");
          scanGradient.addColorStop(
            0.82,
            `rgba(125, 211, 252, ${gridIntensity * 0.03})`
          );
          scanGradient.addColorStop(
            1,
            `rgba(212, 196, 174, ${gridIntensity * 0.075})`
          );

          ctx.fillStyle = scanGradient;
          ctx.fillRect(0, scanLineY - 120, width, 120);

          ctx.strokeStyle = `rgba(125, 211, 252, ${gridIntensity * 0.16})`;
          ctx.beginPath();
          ctx.moveTo(0, scanLineY);
          ctx.lineTo(width, scanLineY);
          ctx.stroke();
        }
      }

      const m = mouseRef.current;

      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];
        if (animateStep) {
          star.z -= 1.45 * warpFactor.current * star.speedMultiplier;
          if (star.z <= 0) {
            star.z = 1000;
            star.x = Math.random() * width - width / 2;
            star.y = Math.random() * height - height / 2;
          }
        }

        const px = (star.x / star.z) * 450 + width / 2;
        const py = (star.y / star.z) * 450 + height / 2;

        if (px >= 0 && px < width && py >= 0 && py < height) {
          if (animateStep && warpFactor.current > 1.5) {
            const prevZ = star.z + 18 * warpFactor.current;
            const pXPrev = (star.x / prevZ) * 450 + width / 2;
            const pYPrev = (star.y / prevZ) * 450 + height / 2;

            ctx.strokeStyle = star.color;
            ctx.lineWidth = star.size * (1 + warpFactor.current * 0.045);
            ctx.beginPath();
            ctx.moveTo(pXPrev, pYPrev);
            ctx.lineTo(px, py);
            ctx.stroke();
          } else {
            ctx.fillStyle = star.color;
            ctx.beginPath();
            ctx.arc(px, py, star.size, 0, Math.PI * 2);
            ctx.fill();

            if (interactive && m.active) {
              const dx = px - m.x;
              const dy = py - m.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < 130) {
                const alpha = (1 - dist / 130) * 0.28;
                ctx.strokeStyle = `rgba(125, 211, 252, ${alpha})`;
                ctx.lineWidth = 0.6;
                ctx.beginPath();
                ctx.moveTo(m.x, m.y);
                ctx.lineTo(px, py);
                ctx.stroke();
              }
            }
          }
        }
      }

      if (animateStep && warpFactor.current > 5) {
        const emitX = interactive && m.active ? m.x : width / 2;
        const emitY = interactive && m.active ? m.y : height / 2;

        for (let j = 0; j < Math.floor(warpFactor.current / 5); j++) {
          exhaustParticles.push({
            x: emitX,
            y: emitY,
            vx: (Math.random() - 0.5) * 11,
            vy: (Math.random() - 0.5) * 11,
            size: Math.random() * 2.5 + 0.8,
            color: Math.random() > 0.45 ? "#7DD3FC" : "#D4C4AE",
            alpha: 0.9,
            decay: Math.random() * 0.025 + 0.02,
          });
        }
      }

      for (let i = exhaustParticles.length - 1; i >= 0; i--) {
        const p = exhaustParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;
        p.size *= 0.96;

        if (p.alpha <= 0 || p.size < 0.2) {
          exhaustParticles.splice(i, 1);
          continue;
        }

        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      }
    };

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      if (prefersReducedMotion) {
        drawFrame(false);
      }
    };
    window.addEventListener("resize", handleResize);

    if (prefersReducedMotion) {
      drawFrame(false);
    } else {
      const renderLoop = () => {
        drawFrame(true);
        animationFrameId = requestAnimationFrame(renderLoop);
      };
      renderLoop();
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [starColor, gridIntensity, interactive]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    mouseRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    };
  };

  const handleMouseLeave = () => {
    mouseRef.current = { x: -1000, y: -1000, active: false };
  };

  return (
    <canvas
      ref={canvasRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="fixed inset-0 w-full h-full pointer-events-auto z-0"
      style={{ mixBlendMode: "screen" }}
    />
  );
}
