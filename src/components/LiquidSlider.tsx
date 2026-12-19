"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

/* Apple-style Liquid Glass sliding control.
   Tap a segment, or drag the glass thumb: it follows the finger,
   stretches + magnifies while dragging, then springs/snaps to the
   nearest segment on release. Buttons stay real buttons, so keyboard
   and screen-reader use keep working. */

export function clampPos(pos: number, count: number): number {
  return Math.min(Math.max(pos, 0), Math.max(count - 1, 0));
}

export function nearestIndex(pos: number, count: number): number {
  return Math.round(clampPos(pos, count));
}

export interface LiquidOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface Props<T extends string> {
  options: Array<LiquidOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  /** nav = floating bottom pill (vertical sidebar on desktop) */
  variant?: "segment" | "nav";
  disabled?: boolean;
  /** Hide the thumb (e.g. Settings open over the nav). */
  thumbHidden?: boolean;
  className?: string;
}

export default function LiquidSlider<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = "segment",
  disabled = false,
  thumbHidden = false,
  className = "",
}: Props<T>) {
  const count = options.length;
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; moved: boolean } | null>(null);
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [stretch, setStretch] = useState(1);
  const lastPosRef = useRef(activeIndex);
  const [vertical, setVertical] = useState(false);

  // The nav becomes a vertical sidebar on desktop.
  useEffect(() => {
    if (variant !== "nav") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setVertical(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [variant]);

  const posFromPointer = useCallback(
    (clientX: number, clientY: number): number => {
      const el = rootRef.current;
      if (!el) return activeIndex;
      const rect = el.getBoundingClientRect();
      const pad = variant === "nav" ? 6 : 4;
      const size = (vertical ? rect.height : rect.width) - pad * 2;
      const start = (vertical ? rect.top : rect.left) + pad;
      const coord = vertical ? clientY : clientX;
      const segment = size / count;
      return clampPos((coord - start) / segment - 0.5, count);
    },
    [activeIndex, count, variant, vertical],
  );

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || e.button > 0) return;
    dragRef.current = { pointerId: e.pointerId, moved: false };
    rootRef.current?.setPointerCapture(e.pointerId);
    const pos = posFromPointer(e.clientX, e.clientY);
    lastPosRef.current = pos;
    setDragPos(pos);
    setStretch(1.12);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    const pos = posFromPointer(e.clientX, e.clientY);
    const velocity = Math.abs(pos - lastPosRef.current);
    lastPosRef.current = pos;
    if (velocity > 0.01) dragRef.current.moved = true;
    setDragPos(pos);
    // Liquid stretch grows with drag speed, capped for refinement.
    setStretch(1.12 + Math.min(velocity * 1.6, 0.38));
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    const pos = posFromPointer(e.clientX, e.clientY);
    dragRef.current = null;
    setDragPos(null);
    setStretch(1);
    if (commit && !disabled) {
      const next = options[nearestIndex(pos, count)];
      if (next && next.value !== value) onChange(next.value);
    }
  };

  const displayPos = dragPos ?? activeIndex;
  const dragging = dragPos !== null;
  const nearest = nearestIndex(displayPos, count);
  const pad = variant === "nav" ? 6 : 4;

  const thumbStyle: CSSProperties = vertical
    ? {
        left: pad,
        right: pad,
        top: pad,
        height: `calc((100% - ${pad * 2}px) / ${count})`,
        transform: `translateY(${displayPos * 100}%) scaleY(${stretch}) scaleX(${dragging ? 1.06 : 1})`,
        opacity: thumbHidden ? 0 : 1,
      }
    : {
        top: pad,
        bottom: pad,
        left: pad,
        width: `calc((100% - ${pad * 2}px) / ${count})`,
        transform: `translateX(${displayPos * 100}%) scaleX(${stretch}) scaleY(${dragging ? 1.1 : 1})`,
        opacity: thumbHidden ? 0 : 1,
      };

  return (
    <div
      ref={rootRef}
      role="tablist"
      aria-label={ariaLabel}
      data-dragging={dragging || undefined}
      className={`liquid-slider ${variant === "nav" ? "liquid-slider-nav" : "liquid-slider-segment"} ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, true)}
      onPointerCancel={(e) => endDrag(e, false)}
    >
      <span aria-hidden="true" className="liquid-thumb" style={thumbStyle}>
        <span className="liquid-thumb-spec" />
      </span>
      {options.map((option, i) => {
        const isActive = i === nearest && !thumbHidden;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={option.value === value}
            aria-label={variant === "nav" ? option.label : undefined}
            aria-current={
              variant === "nav" && option.value === value ? "page" : undefined
            }
            disabled={disabled}
            onClick={() => {
              if (!disabled && option.value !== value) onChange(option.value);
            }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowDown" && e.key !== "ArrowLeft" && e.key !== "ArrowUp") return;
              e.preventDefault();
              const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
              const next = options[clampPos(i + dir, count)];
              if (next) {
                onChange(next.value);
                const root = rootRef.current;
                root
                  ?.querySelectorAll<HTMLButtonElement>("[role='tab']")
                  [clampPos(i + dir, count)]?.focus();
              }
            }}
            className={`liquid-seg ${isActive ? "liquid-seg-active" : ""}`}
          >
            {option.icon && (
              <span aria-hidden="true" className="liquid-seg-icon">
                {option.icon}
              </span>
            )}
            <span className="liquid-seg-label">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
