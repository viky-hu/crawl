"use client";

import { useCallback, useRef, useState } from "react";
import { SIGNAL_HOTSPOTS, type SignalHotspotConfig } from "./heron.config";
import styles from "./heron.module.css";

interface CanvasCrosshairOverlayProps {
  interactive: boolean;
}

interface DragRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Interactive Heron-inspired blueprint inspection layer over the hero artwork:
 * - Full-span difference-blended crosshair hairlines tracking pointer at 60fps via refs
 * - #F15534 center `+` reticle & live X/Y pixel coordinates
 * - Click-and-drag blueprint dashed marquee box revealing signal cards
 * - Two pulsing #FA3600 recruitment signal beacons locked to artwork coordinates
 */
export function CanvasCrosshairOverlay({
  interactive,
}: CanvasCrosshairOverlayProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const hLineRef = useRef<HTMLDivElement>(null);
  const vLineRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const xLabelRef = useRef<HTMLSpanElement>(null);
  const yLabelRef = useRef<HTMLSpanElement>(null);

  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [isHovering, setIsHovering] = useState(false);
  const [activeIds, setActiveIds] = useState<string[]>([]);
  const [hoveredBeaconId, setHoveredBeaconId] = useState<string | null>(null);
  const [dragRect, setDragRect] = useState<DragRect | null>(null);

  const updatePointerVisuals = useCallback((localX: number, localY: number) => {
    if (hLineRef.current) {
      hLineRef.current.style.transform = `translate3d(0, ${localY}px, 0)`;
    }
    if (vLineRef.current) {
      vLineRef.current.style.transform = `translate3d(${localX}px, 0, 0)`;
    }
    if (reticleRef.current) {
      reticleRef.current.style.transform = `translate3d(${localX}px, ${localY}px, 0)`;
    }
    if (xLabelRef.current) {
      xLabelRef.current.textContent = `X:${Math.round(localX)}PX`;
    }
    if (yLabelRef.current) {
      yLabelRef.current.textContent = `Y:${Math.round(localY)}PX`;
    }
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactive || !hostRef.current) return;
      const rect = hostRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      updatePointerVisuals(x, y);

      if (dragOriginRef.current) {
        const origin = dragOriginRef.current;
        const left = Math.min(origin.x, x);
        const top = Math.min(origin.y, y);
        const width = Math.abs(x - origin.x);
        const height = Math.abs(y - origin.y);
        setDragRect({ left, top, width, height });

        // Activate any beacon contained inside the dragged blueprint selection
        const matched = SIGNAL_HOTSPOTS.filter((spot) => {
          const sx = (spot.xPercent / 100) * rect.width;
          const sy = (spot.yPercent / 100) * rect.height;
          return sx >= left && sx <= left + width && sy >= top && sy <= top + height;
        }).map((spot) => spot.id);
        setActiveIds(matched);
      }
    },
    [interactive, updatePointerVisuals]
  );

  const handlePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactive || !hostRef.current) return;
      const rect = hostRef.current.getBoundingClientRect();
      updatePointerVisuals(e.clientX - rect.left, e.clientY - rect.top);
      setIsHovering(true);
    },
    [interactive, updatePointerVisuals]
  );

  const handlePointerLeave = useCallback(() => {
    setIsHovering(false);
    dragOriginRef.current = null;
    setDragRect(null);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!interactive || !hostRef.current) return;
      if ((e.target as HTMLElement).closest("button")) return;
      const rect = hostRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      dragOriginRef.current = { x, y };
      setDragRect({ left: x, top: y, width: 0, height: 0 });
      setActiveIds([]);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [interactive]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragOriginRef.current = null;
      setDragRect(null);
    },
    []
  );

  const toggleBeacon = (spot: SignalHotspotConfig) => {
    setActiveIds((prev) => (prev.includes(spot.id) ? [] : [spot.id]));
  };

  return (
    <div
      ref={hostRef}
      className={`${styles.interactHost} ${interactive ? styles.interactReady : ""}`}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      {/* Pulsing #FA3600 recruitment signal squares (locked to artwork coordinates) */}
      {SIGNAL_HOTSPOTS.map((spot) => {
        const isOpen =
          hoveredBeaconId === spot.id || activeIds.includes(spot.id);
        return (
          <div
            key={spot.id}
            className={styles.beaconAnchor}
            style={{
              left: `${spot.xPercent}%`,
              top: `${spot.yPercent}%`,
            }}
          >
            <button
              type="button"
              className={styles.beaconSquare}
              aria-label={`${spot.code}: ${spot.title}`}
              aria-expanded={isOpen}
              onMouseEnter={() => setHoveredBeaconId(spot.id)}
              onMouseLeave={() => setHoveredBeaconId(null)}
              onFocus={() => setHoveredBeaconId(spot.id)}
              onBlur={() => setHoveredBeaconId(null)}
              onClick={() => toggleBeacon(spot)}
            />
            {isOpen && (
              <div
                className={`${styles.beaconCard} ${
                  spot.align === "right" ? styles.beaconCardRight : styles.beaconCardLeft
                }`}
                role="status"
              >
                <div className={styles.beaconCardCode}>{spot.code}</div>
                <div className={styles.beaconCardTitle}>{spot.title}</div>
                <p className={styles.beaconCardDetail}>{spot.detail}</p>
                <div className={styles.beaconCardMetric}>{spot.metric}</div>
              </div>
            )}
          </div>
        );
      })}

      {/* Drag selection dashed marquee box */}
      {dragRect && (dragRect.width > 4 || dragRect.height > 4) && (
        <div
          className={styles.dragMarquee}
          style={{
            left: dragRect.left,
            top: dragRect.top,
            width: dragRect.width,
            height: dragRect.height,
          }}
        />
      )}

      {/* Full-span Heron-style blueprint crosshair lines + live X/Y reticle */}
      <div
        className={`${styles.crosshairLayer} ${isHovering ? styles.crosshairVisible : ""}`}
        aria-hidden="true"
      >
        <div ref={hLineRef} className={styles.crosshairLineH} />
        <div ref={vLineRef} className={styles.crosshairLineV} />
        <div ref={reticleRef} className={styles.crosshairReticle}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className={styles.reticlePlus}
          >
            <path d="M8 0V16M0 8H16" stroke="#F15534" strokeWidth="1.25" />
          </svg>
          <div className={styles.coordStack}>
            <span ref={xLabelRef} className={styles.coordBadge}>
              X:0PX
            </span>
            <span ref={yLabelRef} className={styles.coordBadge}>
              Y:0PX
            </span>
          </div>
          <div className={styles.dragHintBadge}>
            悬停查看信号点 · 拖拽框选检视
          </div>
        </div>
      </div>
    </div>
  );
}
