'use client';

import { memo, useEffect, useRef } from 'react';

export const AmbientOrbs = memo(function AmbientOrbs() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    if (prefersReduced || isCoarsePointer) return;

    const container = containerRef.current;
    if (!container) return;

    const layers = Array.from(container.querySelectorAll<HTMLElement>('[data-depth]')).map((el) => ({
      el,
      depth: parseFloat(el.dataset.depth || '0.02'),
    }));
    if (layers.length === 0) return;

    let rafId: number | null = null;
    let targetX = 0;
    let targetY = 0;

    const onMouseMove = (e: MouseEvent) => {
      targetX = e.clientX - window.innerWidth / 2;
      targetY = e.clientY - window.innerHeight / 2;

      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          for (let i = 0; i < layers.length; i++) {
            const { el, depth } = layers[i];
            el.style.transform = `translate3d(${(-targetX * depth).toFixed(1)}px, ${(-targetY * depth).toFixed(1)}px, 0)`;
          }
        });
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 overflow-hidden pointer-events-none select-none z-0"
      style={{ contain: 'strict' }}
      aria-hidden="true"
    >
      {/* Top-Left Sculpted Royal-Blue Glass Sphere */}
      <div
        data-depth="0.018"
        className="absolute -top-24 -left-20 sm:-top-28 sm:-left-16"
        style={{ transform: 'translate3d(0,0,0)' }}
      >
        <div className="orb-float-1 glass-orb-tl w-64 h-64 sm:w-96 sm:h-96 rounded-[46%_54%_58%_42%/44%_48%_52%_56%] relative">
          <div className="hidden sm:block absolute top-6 left-10 w-36 h-16 rounded-full bg-white/35 -rotate-24" />
        </div>
      </div>

      {/* Soft Ambient Cyan Radial Glow (Zero blur-3xl filter cost) */}
      <div
        data-depth="0.012"
        className="hidden sm:block absolute top-1/2 right-[8%] -translate-y-1/2 w-96 h-96 rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(34, 211, 238, 0.22) 0%, rgba(34, 211, 238, 0) 70%)',
          transform: 'translate3d(0,0,0)',
        }}
      />

      {/* Bottom-Left Pale Periwinkle Liquid Glass Lobe */}
      <div
        data-depth="0.014"
        className="hidden sm:block absolute -bottom-28 -left-24"
        style={{ transform: 'translate3d(0,0,0)' }}
      >
        <div className="orb-float-2 glass-orb-bl w-[26rem] h-[26rem] rounded-[54%_46%_42%_58%/52%_58%_42%_48%]" />
      </div>

      {/* Bottom-Right Large Translucent Aqua Bubble */}
      <div
        data-depth="0.02"
        className="absolute -bottom-24 -right-20 sm:-bottom-20 sm:-right-14"
        style={{ transform: 'translate3d(0,0,0)' }}
      >
        <div className="orb-float-2 glass-orb-br-lg w-72 h-72 sm:w-[27rem] sm:h-[27rem] rounded-full relative">
          <div className="hidden sm:block absolute top-8 left-12 w-28 h-12 rounded-full bg-white/45 -rotate-18" />
        </div>
      </div>

      {/* Bottom-Right Iridescent Glass Droplet Sphere */}
      <div
        data-depth="0.032"
        className="absolute bottom-20 right-4 sm:bottom-12 sm:right-12"
        style={{ transform: 'translate3d(0,0,0)' }}
      >
        <div className="orb-float-3 glass-orb-droplet w-16 h-16 sm:w-28 sm:h-28 rounded-full relative">
          <div className="absolute top-2.5 left-3.5 sm:top-3 sm:left-4 w-5 sm:w-6 h-3 sm:h-3.5 rounded-full bg-white/80 -rotate-30" />
        </div>
      </div>
    </div>
  );
});
