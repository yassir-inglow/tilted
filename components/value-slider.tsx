"use client";

import { KeyboardEvent, PointerEvent, useEffect, useId, useMemo, useRef, useState } from "react";

import styles from "./value-slider.module.css";

export type ValueSliderProps = {
  ariaLabel?: string;
  formatValue?: (value: number) => string;
  id?: string;
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  /** When set (e.g. 5 words), the slider snaps between that many evenly spaced values from min→max and shows a dot + label per step. */
  stepLabels?: string[];
  step?: number;
  value: number;
};

function clampValue(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function rubberBand(offset: number, size: number) {
  const maxOvershoot = 15;

  if (offset < 0) {
    const overshoot = Math.min(-offset, maxOvershoot);
    return -overshoot;
  }

  if (offset > size) {
    const overshoot = Math.min(offset - size, maxOvershoot);
    return size + overshoot;
  }

  return offset;
}

function discreteNumericSteps(count: number, min: number, max: number): number[] {
  if (count <= 0) {
    return [];
  }

  if (count === 1) {
    return [min];
  }

  const range = max - min;
  return Array.from({ length: count }, (_, i) => min + (i / (count - 1)) * range);
}

function nearestDiscreteValue(value: number, steps: number[]): number {
  if (steps.length === 0) {
    return value;
  }

  return steps.reduce((best, v) => (Math.abs(v - value) < Math.abs(best - value) ? v : best));
}

function stepIndexForValue(value: number, steps: number[]): number {
  if (steps.length === 0) {
    return 0;
  }

  let best = 0;
  let bestD = Infinity;

  for (let i = 0; i < steps.length; i++) {
    const d = Math.abs(steps[i] - value);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }

  return best;
}

/** Must match `.content` / `.stepDots` horizontal padding in `value-slider.module.css`. */
const TRACK_PAD_PX = 10;
/** Must match `.stepDot` width/height. */
const STEP_DOT_PX = 6;
/** First/last dot centers sit `TRACK_PAD_PX + STEP_DOT_PX/2` from track edges; span for progress 0→1 is `100% - (2*TRACK_PAD_PX + STEP_DOT_PX)`. */
const DISCRETE_INNER_SUB_PX = 2 * TRACK_PAD_PX + STEP_DOT_PX;
/**
 * Fill width so the handle center matches dot centers: fill right = pad + dot/2 + p*(W - inner) + 5 (divider inset from fill right).
 */
const DISCRETE_FILL_WIDTH_BASE_PX = TRACK_PAD_PX + STEP_DOT_PX / 2 + 6;

export function ValueSlider({
  ariaLabel = "Slider",
  formatValue,
  id,
  label,
  max,
  min,
  onChange,
  step = 1,
  stepLabels,
  value,
}: ValueSliderProps) {
  const generatedId = useId();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const valueRef = useRef<HTMLSpanElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const velocityRef = useRef(0);
  const lastSampleRef = useRef<{ time: number; value: number } | null>(null);
  const inputId = id ?? generatedId;
  const range = Math.max(max - min, 1);

  const isDiscrete = Boolean(stepLabels && stepLabels.length > 0);
  const discreteSteps = useMemo(
    () => (isDiscrete && stepLabels ? discreteNumericSteps(stepLabels.length, min, max) : []),
    [isDiscrete, stepLabels, min, max],
  );

  const clampedValue = clampValue(value, min, max);
  const snappedExternal = isDiscrete ? nearestDiscreteValue(clampedValue, discreteSteps) : clampedValue;
  const displayValueRef = useRef(snappedExternal);
  const [displayValue, setDisplayValue] = useState(snappedExternal);
  const [isDragging, setIsDragging] = useState(false);
  const [isHandleOverText, setIsHandleOverText] = useState(false);
  const clampedDisplayValue = clampValue(displayValue, min, max);
  const snappedDisplay = isDiscrete ? nearestDiscreteValue(clampedDisplayValue, discreteSteps) : clampedDisplayValue;
  const visualProgress = (snappedDisplay - min) / range;
  const activeStepIndex = isDiscrete ? stepIndexForValue(snappedDisplay, discreteSteps) : -1;

  const renderedValue = formatValue
    ? formatValue(snappedDisplay)
    : isDiscrete && stepLabels
      ? stepLabels[activeStepIndex] ?? String(snappedDisplay)
      : String(snappedDisplay);

  const isAtMin = !isDiscrete && visualProgress <= 0;
  const fillWidth = isDiscrete
    ? `calc(${DISCRETE_FILL_WIDTH_BASE_PX}px + ${visualProgress} * (100% - ${DISCRETE_INNER_SUB_PX}px))`
    : isAtMin
      ? "2px"
      : `calc(${visualProgress * 100}% + 1px)`;

  function commitDisplayValue(nextValue: number) {
    const next = isDiscrete ? nearestDiscreteValue(nextValue, discreteSteps) : nextValue;
    displayValueRef.current = next;
    setDisplayValue(next);
  }

  function stopAnimation() {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }

  function valueFromClientX(clientX: number) {
    const shell = shellRef.current;
    if (!shell) {
      return clampedValue;
    }

    const rect = shell.getBoundingClientRect();
    const offset = clientX - rect.left;
    const w = Math.max(rect.width, 1);

    if (isDiscrete && discreteSteps.length > 0) {
      const softenedOffset = rubberBand(offset, w);
      const innerSpan = w - DISCRETE_INNER_SUB_PX;
      const t = Math.max(
        0,
        Math.min(1, (softenedOffset - TRACK_PAD_PX - STEP_DOT_PX / 2) / Math.max(innerSpan, 1e-6)),
      );
      return min + t * range;
    }

    const softenedOffset = rubberBand(offset, w);
    return min + (softenedOffset / w) * range;
  }

  function animateBackToBounds(startValue: number, initialVelocity: number) {
    stopAnimation();

    const target = clampValue(startValue, min, max);
    let position = startValue;
    let velocity = initialVelocity;
    let previousTime: number | null = null;

    function tick(now: number) {
      if (previousTime === null) {
        previousTime = now;
      }

      const deltaTime = Math.min((now - previousTime) / 1000, 0.032);
      previousTime = now;

      const stiffness = 340;
      const damping = 28;
      const distance = target - position;

      velocity += distance * stiffness * deltaTime;
      velocity *= Math.exp(-damping * deltaTime);
      position += velocity * deltaTime;

      if (Math.abs(distance) < 0.001 && Math.abs(velocity) < 0.001) {
        commitDisplayValue(target);
        velocityRef.current = 0;
        frameRef.current = null;
        return;
      }

      commitDisplayValue(position);
      frameRef.current = requestAnimationFrame(tick);
    }

    frameRef.current = requestAnimationFrame(tick);
  }

  function updateDrag(clientX: number) {
    const raw = valueFromClientX(clientX);
    const nextValue = isDiscrete ? nearestDiscreteValue(raw, discreteSteps) : raw;
    const now = performance.now();
    const previousSample = lastSampleRef.current;

    if (previousSample) {
      const deltaTime = Math.max((now - previousSample.time) / 1000, 0.001);
      velocityRef.current = (nextValue - previousSample.value) / deltaTime;
    }

    lastSampleRef.current = {
      time: now,
      value: nextValue,
    };

    commitDisplayValue(nextValue);
    onChange(clampValue(nextValue, min, max));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    stopAnimation();
    event.currentTarget.setPointerCapture(event.pointerId);
    updateDrag(event.clientX);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) {
      return;
    }

    updateDrag(event.clientX);
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) {
      return;
    }

    draggingRef.current = false;
    setIsDragging(false);
    lastSampleRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (isDiscrete && discreteSteps.length > 0) {
      const target = nearestDiscreteValue(clampValue(displayValueRef.current, min, max), discreteSteps);
      commitDisplayValue(target);
      onChange(target);
      return;
    }

    animateBackToBounds(displayValueRef.current, velocityRef.current);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }

    event.preventDefault();
    stopAnimation();

    const direction = event.key === "ArrowRight" ? 1 : -1;

    if (isDiscrete && discreteSteps.length > 0) {
      const idx = stepIndexForValue(clampedValue, discreteSteps);
      const nextIdx = clampValue(idx + direction, 0, discreteSteps.length - 1);
      const nextValue = discreteSteps[nextIdx];
      commitDisplayValue(nextValue);
      onChange(nextValue);
      return;
    }

    const nextValue = clampValue(clampedValue + direction * step, min, max);
    commitDisplayValue(nextValue);
    onChange(nextValue);
  }

  useEffect(() => {
    if (draggingRef.current) {
      return;
    }

    commitDisplayValue(isDiscrete ? nearestDiscreteValue(clampedValue, discreteSteps) : clampedValue);
  }, [clampedValue, isDiscrete, discreteSteps]);

  useEffect(() => {
    return () => {
      stopAnimation();
    };
  }, []);

  useEffect(() => {
    function updateReachedState() {
      const shell = shellRef.current;
      const fill = fillRef.current;
      const labelNode = labelRef.current;
      const valueNode = valueRef.current;

      if (!shell || !fill || !labelNode || !valueNode) {
        return;
      }

      const shellRect = shell.getBoundingClientRect();
      const fillRect = fill.getBoundingClientRect();
      const labelRect = labelNode.getBoundingClientRect();
      const valueRect = valueNode.getBoundingClientRect();
      const handleCenterX = fillRect.right - shellRect.left - 5;
      const tolerance = 8;
      const labelLeft = labelRect.left - shellRect.left;
      const labelRight = labelRect.right - shellRect.left;
      const valueLeft = valueRect.left - shellRect.left;
      const valueRight = valueRect.right - shellRect.left;

      setIsHandleOverText(
        (handleCenterX >= labelLeft - tolerance && handleCenterX <= labelRight + tolerance) ||
          (handleCenterX >= valueLeft - tolerance && handleCenterX <= valueRight + tolerance),
      );
    }

    updateReachedState();

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateReachedState) : null;

    if (resizeObserver) {
      if (shellRef.current) {
        resizeObserver.observe(shellRef.current);
      }
      if (fillRef.current) {
        resizeObserver.observe(fillRef.current);
      }
      if (labelRef.current) {
        resizeObserver.observe(labelRef.current);
      }
      if (valueRef.current) {
        resizeObserver.observe(valueRef.current);
      }
    }

    window.addEventListener("resize", updateReachedState);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateReachedState);
    };
  }, [displayValue, renderedValue]);

  const trackShellClass = `${styles.trackShell} ${isDragging ? styles.dragging : ""}`;

  return (
    <div className={styles.root}>
      <div
        aria-label={ariaLabel}
        aria-orientation="horizontal"
        aria-valuemax={max}
        aria-valuemin={min}
        aria-valuenow={snappedDisplay}
        aria-valuetext={renderedValue}
        className={trackShellClass}
        id={inputId}
        ref={shellRef}
        role="slider"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerCancel={handlePointerEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
      >
        <div className={styles.trackMain}>
          <div
            aria-hidden="true"
            className={`${styles.fill} ${isAtMin ? styles.fillAtMin : ""}`}
            ref={fillRef}
            style={{
              width: fillWidth,
            }}
          >
            <span
              className={`${styles.divider} ${isAtMin ? styles.dividerAtMin : ""} ${isHandleOverText ? styles.dimmedDivider : ""}`}
            />
          </div>

          {isDiscrete && stepLabels ? (
            <div aria-hidden="true" className={styles.stepDots}>
              {stepLabels.map((_, i) => (
                <span
                  className={`${styles.stepDot} ${i === activeStepIndex ? styles.stepDotActive : ""}`}
                  key={i}
                />
              ))}
            </div>
          ) : null}

          <div className={styles.content}>
            <span className={styles.label} ref={labelRef}>
              {label}
            </span>
            <span className={styles.value} ref={valueRef}>
              {renderedValue}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
