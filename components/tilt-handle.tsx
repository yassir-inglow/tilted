"use client";

import { KeyboardEvent, PointerEvent, useEffect, useId, useRef, useState } from "react";

import { formatControlValue } from "@/lib/editor";

import styles from "./tilt-handle.module.css";

type AxisRange = {
  min: number;
  max: number;
  step: number;
};

type TiltHandleProps = {
  ariaLabel?: string;
  label?: string | null;
  rotateX: number;
  rotateY: number;
  rotateXRange: AxisRange;
  rotateYRange: AxisRange;
  onChange: (nextValue: { rotateX: number; rotateY: number }) => void;
  // Tuning props (optional — fall back to built-in defaults)
  glowRadiusSteps?: number;
  dotGlowAlpha?: number;
  dotDragScaleMax?: number;
  dotDragBaseScale?: number;
  dotIdleScaleMax?: number;
  dotIdleScaleRadiusSteps?: number;
  waveDuration?: number;
};

type GridCell = {
  column: number;
  row: number;
};

type GridPoint = {
  x: number;
  y: number;
};

const GRID_COLUMNS = 19;
const GRID_ROWS = 9;
const DOT_SIZE = 4;
const DOT_GAP = 8;
const SURFACE_PAD_X = 10;
const SURFACE_PAD_Y = 10;
const GRID_STEP = DOT_SIZE + DOT_GAP;
const HANDLE_SIZE = 18;
const HANDLE_SCALE_IDLE = 0.84;
const HANDLE_SCALE_ACTIVE = 1.18;
const DOT_BASE_ALPHA = 0.12;
const DOT_AXIS_ALPHA = 0.4;
const DOT_GLOW_ALPHA = 1;
const GLOW_RADIUS_STEPS = 4.5;
const DOT_IDLE_SCALE_MAX = 1.28;
const DOT_DRAG_SCALE_MAX = 1.6;
const DOT_DRAG_BASE_SCALE = 0.72;
const DOT_IDLE_SCALE_RADIUS_STEPS = 2.15;

const DOTS = Array.from({ length: GRID_ROWS * GRID_COLUMNS }, (_, index) => ({
  column: index % GRID_COLUMNS,
  row: Math.floor(index / GRID_COLUMNS),
}));

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundToStep(value: number, step: number) {
  if (step <= 0) {
    return value;
  }

  const precision = Math.max(0, `${step}`.split(".")[1]?.length ?? 0);
  return Number((Math.round(value / step) * step).toFixed(precision));
}

function progressToValue(progress: number, range: AxisRange) {
  const rawValue = range.min + clamp(progress, 0, 1) * (range.max - range.min);
  return clamp(roundToStep(rawValue, range.step), range.min, range.max);
}

function valueToIndex(value: number, range: AxisRange, count: number) {
  const progress = (clamp(value, range.min, range.max) - range.min) / Math.max(range.max - range.min, 1e-6);
  return Math.round(progress * Math.max(count - 1, 1));
}

function indexToValue(index: number, range: AxisRange, count: number) {
  const safeIndex = clamp(index, 0, Math.max(count - 1, 0));
  const progress = count <= 1 ? 0 : safeIndex / (count - 1);
  return progressToValue(progress, range);
}

function gridCellToPoint(cell: GridCell): GridPoint {
  return {
    x: SURFACE_PAD_X + DOT_SIZE / 2 + cell.column * GRID_STEP,
    y: SURFACE_PAD_Y + DOT_SIZE / 2 + cell.row * GRID_STEP,
  };
}

function clampToGrid(point: GridPoint): GridPoint {
  const minX = SURFACE_PAD_X + DOT_SIZE / 2;
  const maxX = minX + (GRID_COLUMNS - 1) * GRID_STEP;
  const minY = SURFACE_PAD_Y + DOT_SIZE / 2;
  const maxY = minY + (GRID_ROWS - 1) * GRID_STEP;

  return {
    x: clamp(point.x, minX, maxX),
    y: clamp(point.y, minY, maxY),
  };
}

function pointToNearestCell(point: GridPoint): GridCell {
  const clampedPoint = clampToGrid(point);
  const minX = SURFACE_PAD_X + DOT_SIZE / 2;
  const minY = SURFACE_PAD_Y + DOT_SIZE / 2;

  return {
    column: clamp(Math.round((clampedPoint.x - minX) / GRID_STEP), 0, GRID_COLUMNS - 1),
    row: clamp(Math.round((clampedPoint.y - minY) / GRID_STEP), 0, GRID_ROWS - 1),
  };
}

function getDistanceFalloff(distance: number, radius: number) {
  if (distance >= radius) {
    return 0;
  }

  return 1 - (distance / radius) ** 2;
}

function valuesToCell(rotateX: number, rotateY: number, rotateXRange: AxisRange, rotateYRange: AxisRange): GridCell {
  return {
    column: valueToIndex(rotateY, rotateYRange, GRID_COLUMNS),
    row: GRID_ROWS - 1 - valueToIndex(rotateX, rotateXRange, GRID_ROWS),
  };
}

function cellToValues(cell: GridCell, rotateXRange: AxisRange, rotateYRange: AxisRange) {
  return {
    rotateX: indexToValue(GRID_ROWS - 1 - cell.row, rotateXRange, GRID_ROWS),
    rotateY: indexToValue(cell.column, rotateYRange, GRID_COLUMNS),
  };
}

export function TiltHandle({
  ariaLabel = "3D rotation",
  label = "3D Rotation",
  rotateX,
  rotateY,
  rotateXRange,
  rotateYRange,
  onChange,
  glowRadiusSteps = GLOW_RADIUS_STEPS,
  dotGlowAlpha = DOT_GLOW_ALPHA,
  dotDragScaleMax = DOT_DRAG_SCALE_MAX,
  dotDragBaseScale = DOT_DRAG_BASE_SCALE,
  dotIdleScaleMax = DOT_IDLE_SCALE_MAX,
  dotIdleScaleRadiusSteps = DOT_IDLE_SCALE_RADIUS_STEPS,
  waveDuration = 200,
}: TiltHandleProps) {
  const inputId = useId();
  const descriptionId = `${inputId}-values`;
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLSpanElement | null>(null);
  const dotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const draggingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const exitRafRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef(0);
  const exitStartTimeRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const livePointRef = useRef<GridPoint>(gridCellToPoint(valuesToCell(rotateX, rotateY, rotateXRange, rotateYRange)));
  const activeCellRef = useRef<GridCell>(valuesToCell(rotateX, rotateY, rotateXRange, rotateYRange));
  const lastCommittedCellRef = useRef<GridCell>(activeCellRef.current);

  function updateHandlePosition(point: GridPoint) {
    const handle = handleRef.current;
    if (!handle) {
      return;
    }

    handle.style.transform = `translate3d(${point.x - HANDLE_SIZE / 2}px, ${point.y - HANDLE_SIZE / 2}px, 0)`;
  }

  function updateDots(activeCell: GridCell, livePoint: GridPoint, isDragging: boolean, skipAxisHighlight = false) {
    const focusPoint = isDragging ? livePoint : gridCellToPoint(activeCell);
    const focusRadius = isDragging ? glowRadiusSteps : dotIdleScaleRadiusSteps;

    for (let index = 0; index < DOTS.length; index += 1) {
      const dot = dotRefs.current[index];
      if (!dot) {
        continue;
      }

      const { column, row } = DOTS[index];
      const isAxisDot = !isDragging && (row === activeCell.row || column === activeCell.column);
      const axisAlpha = isAxisDot && !skipAxisHighlight ? DOT_AXIS_ALPHA : DOT_BASE_ALPHA;

      let glowAlpha = DOT_BASE_ALPHA;
      const dotPoint = gridCellToPoint({ column, row });
      const distance = Math.hypot(dotPoint.x - focusPoint.x, dotPoint.y - focusPoint.y) / GRID_STEP;
      const falloff = getDistanceFalloff(distance, focusRadius);

      if (isDragging) {
        glowAlpha = DOT_BASE_ALPHA + falloff * (dotGlowAlpha - DOT_BASE_ALPHA);
      }

      const axisScaleBoost = isAxisDot && !skipAxisHighlight ? 0.08 : 0;
      const dotScale = isDragging
        ? dotDragBaseScale + falloff * (dotDragScaleMax - dotDragBaseScale)
        : 1 + falloff * (dotIdleScaleMax - 1) + axisScaleBoost;

      dot.style.setProperty("--dot-alpha", `${Math.max(axisAlpha, glowAlpha, DOT_BASE_ALPHA)}`);
      dot.style.setProperty("--dot-scale", dotScale.toFixed(3));
    }
  }

  function updateDotsWithWave(focusPoint: GridPoint, waveRadius: number) {
    for (let index = 0; index < DOTS.length; index += 1) {
      const dot = dotRefs.current[index];
      if (!dot) continue;

      const { column, row } = DOTS[index];
      const dotPoint = gridCellToPoint({ column, row });
      const dist = Math.hypot(dotPoint.x - focusPoint.x, dotPoint.y - focusPoint.y) / GRID_STEP;
      const falloff = getDistanceFalloff(dist, glowRadiusSteps);
      const waveProgress = clamp((waveRadius - dist) / 1.5, 0, 1);

      const targetScale = dotDragBaseScale + falloff * (dotDragScaleMax - dotDragBaseScale);
      const targetAlpha = DOT_BASE_ALPHA + falloff * (dotGlowAlpha - DOT_BASE_ALPHA);

      dot.style.setProperty("--dot-scale", (dotDragBaseScale + waveProgress * (targetScale - dotDragBaseScale)).toFixed(3));
      dot.style.setProperty("--dot-alpha", Math.max(DOT_BASE_ALPHA, DOT_BASE_ALPHA + waveProgress * (targetAlpha - DOT_BASE_ALPHA)).toFixed(3));
    }
  }

  function runExitWave(finalPoint: GridPoint, cell: GridCell) {
    if (exitRafRef.current !== null) {
      window.cancelAnimationFrame(exitRafRef.current);
      exitRafRef.current = null;
    }

    surfaceRef.current?.style.setProperty("--scale-motion-duration", "0ms");
    exitStartTimeRef.current = Date.now();

    const focusPoint = gridCellToPoint(cell);
    const WAVE_SPEED = waveDuration / Math.max(glowRadiusSteps, 0.1);

    // Find the max distance among affected dots
    let maxDist = 0;
    for (let index = 0; index < DOTS.length; index += 1) {
      const { column, row } = DOTS[index];
      const dotPoint = gridCellToPoint({ column, row });
      const dist = Math.hypot(dotPoint.x - finalPoint.x, dotPoint.y - finalPoint.y) / GRID_STEP;
      if (dist <= glowRadiusSteps) maxDist = Math.max(maxDist, dist);
    }

    function exitFrame() {
      exitRafRef.current = null;
      const elapsed = Date.now() - exitStartTimeRef.current;
      const waveRadius = elapsed / WAVE_SPEED;

      for (let index = 0; index < DOTS.length; index += 1) {
        const dot = dotRefs.current[index];
        if (!dot) continue;

        const { column, row } = DOTS[index];
        const dotPoint = gridCellToPoint({ column, row });
        const dragDist = Math.hypot(dotPoint.x - finalPoint.x, dotPoint.y - finalPoint.y) / GRID_STEP;
        if (dragDist > glowRadiusSteps) continue;

        const dragFalloff = getDistanceFalloff(dragDist, glowRadiusSteps);
        const fromScale = dotDragBaseScale + dragFalloff * (dotDragScaleMax - dotDragBaseScale);
        const fromAlpha = DOT_BASE_ALPHA + dragFalloff * (dotGlowAlpha - DOT_BASE_ALPHA);

        const isAxisDot = row === cell.row || column === cell.column;
        const idleDist = Math.hypot(dotPoint.x - focusPoint.x, dotPoint.y - focusPoint.y) / GRID_STEP;
        const idleFalloff = getDistanceFalloff(idleDist, dotIdleScaleRadiusSteps);
        const toScale = 1 + idleFalloff * (dotIdleScaleMax - 1) + (isAxisDot ? 0.08 : 0);
        const toAlpha = isAxisDot ? DOT_AXIS_ALPHA : DOT_BASE_ALPHA;

        // Outer dots move first: progress starts when wave reaches (maxDist - dragDist)
        const waveProgress = clamp((waveRadius - (maxDist - dragDist)) / 1.5, 0, 1);

        dot.style.setProperty("--dot-scale", (fromScale + waveProgress * (toScale - fromScale)).toFixed(3));
        dot.style.setProperty("--dot-alpha", (fromAlpha + waveProgress * (toAlpha - fromAlpha)).toFixed(3));
      }

      if (waveRadius < maxDist + 1.5) {
        exitRafRef.current = window.requestAnimationFrame(exitFrame);
      } else {
        surfaceRef.current?.style.setProperty("--scale-motion-duration", "320ms");
      }
    }

    exitRafRef.current = window.requestAnimationFrame(exitFrame);
  }

  function syncVisuals(point: GridPoint, activeCell: GridCell, isDragging: boolean) {
    updateHandlePosition(point);
    updateDots(activeCell, point, isDragging);
  }

  function commitCellIfNeeded(cell: GridCell) {
    const lastCommittedCell = lastCommittedCellRef.current;
    if (lastCommittedCell.column === cell.column && lastCommittedCell.row === cell.row) {
      return;
    }

    lastCommittedCellRef.current = cell;
    onChange(cellToValues(cell, rotateXRange, rotateYRange));
  }

  function flushDragFrame() {
    rafRef.current = null;

    const clampedPoint = clampToGrid(livePointRef.current);
    const activeCell = pointToNearestCell(clampedPoint);
    livePointRef.current = clampedPoint;
    activeCellRef.current = activeCell;

    updateHandlePosition(clampedPoint);

    const WAVE_SPEED = waveDuration / Math.max(glowRadiusSteps, 0.1);
    const elapsed = Date.now() - dragStartTimeRef.current;
    const waveRadius = elapsed / WAVE_SPEED;
    const waveComplete = waveRadius >= glowRadiusSteps + 1.5;

    if (waveComplete) {
      updateDots(activeCell, clampedPoint, true);
    } else {
      updateDotsWithWave(clampedPoint, waveRadius);
      // Keep the loop going while the wave is still expanding
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushDragFrame);
      }
    }

    commitCellIfNeeded(activeCell);
  }

  function scheduleDragFrame() {
    if (rafRef.current !== null) {
      return;
    }

    rafRef.current = window.requestAnimationFrame(flushDragFrame);
  }

  function getPointFromClient(clientX: number, clientY: number): GridPoint | null {
    const surface = surfaceRef.current;
    if (!surface) {
      return null;
    }

    const rect = surface.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  function settleToCell(cell: GridCell) {
    const settledPoint = gridCellToPoint(cell);
    activeCellRef.current = cell;
    livePointRef.current = settledPoint;
    lastCommittedCellRef.current = cell;
    syncVisuals(settledPoint, cell, false);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) {
      return;
    }

    const point = getPointFromClient(event.clientX, event.clientY);
    if (!point) {
      return;
    }

    event.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (exitRafRef.current !== null) {
      window.cancelAnimationFrame(exitRafRef.current);
      exitRafRef.current = null;
    }
    surfaceRef.current?.style.setProperty("--scale-motion-duration", "0ms");
    dragStartTimeRef.current = Date.now();
    livePointRef.current = point;
    scheduleDragFrame();
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) {
      return;
    }

    const point = getPointFromClient(event.clientX, event.clientY);
    if (!point) {
      return;
    }

    livePointRef.current = point;
    scheduleDragFrame();
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) {
      return;
    }

    draggingRef.current = false;
    setIsDragging(false);

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const finalPoint = clampToGrid(livePointRef.current);
    const finalCell = pointToNearestCell(finalPoint);
    const finalValues = cellToValues(finalCell, rotateXRange, rotateYRange);

    livePointRef.current = finalPoint;
    activeCellRef.current = finalCell;
    lastCommittedCellRef.current = finalCell;

    runExitWave(finalPoint, finalCell);

    // Animate handle from current cursor position to snapped grid cell
    const settledPoint = gridCellToPoint(finalCell);
    const handle = handleRef.current;
    if (handle) {
      // Ensure handle is at the cursor position (last RAF may have been cancelled)
      updateHandlePosition(finalPoint);
      // Force reflow so browser registers current position before starting animation
      handle.getBoundingClientRect();
      handle.style.transition = `transform 380ms cubic-bezier(0.22, 1, 0.36, 1)`;
      updateHandlePosition(settledPoint);
      window.setTimeout(() => {
        if (handleRef.current) {
          handleRef.current.style.transition = "";
        }
      }, 380);
    }

    onChange(finalValues);

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function moveToCell(cell: GridCell) {
    const clampedCell = {
      column: clamp(cell.column, 0, GRID_COLUMNS - 1),
      row: clamp(cell.row, 0, GRID_ROWS - 1),
    };
    const values = cellToValues(clampedCell, rotateXRange, rotateYRange);

    settleToCell(clampedCell);
    onChange(values);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const stepSize = event.shiftKey ? 2 : 1;
    const activeCell = activeCellRef.current;

    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveToCell({
        column: activeCell.column,
        row: activeCell.row - stepSize,
      });
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveToCell({
        column: activeCell.column,
        row: activeCell.row + stepSize,
      });
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveToCell({
        column: activeCell.column - stepSize,
        row: activeCell.row,
      });
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveToCell({
        column: activeCell.column + stepSize,
        row: activeCell.row,
      });
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      moveToCell(valuesToCell(0, 0, rotateXRange, rotateYRange));
    }
  }

  useEffect(() => {
    if (draggingRef.current) {
      return;
    }

    const nextCell = valuesToCell(rotateX, rotateY, rotateXRange, rotateYRange);
    settleToCell(nextCell);
  }, [rotateX, rotateY, rotateXRange, rotateYRange]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (exitRafRef.current !== null) {
        window.cancelAnimationFrame(exitRafRef.current);
      }
    };
  }, []);

  return (
    <section aria-labelledby={inputId} className={styles.root}>
      {label ? (
        <div className={styles.header}>
          <h3 className={styles.title} id={inputId}>
            {label}
          </h3>
        </div>
      ) : null}

      <div
        aria-label={ariaLabel}
        aria-describedby={label ? descriptionId : undefined}
        className={styles.surface}
        data-dragging={isDragging ? "true" : "false"}
        ref={surfaceRef}
        role="group"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerCancel={handlePointerEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
      >
        <div aria-hidden="true" className={styles.grid}>
          {DOTS.map(({ column, row }, index) => (
            <span
              className={styles.dot}
              key={`${row}-${column}`}
              ref={(node) => {
                dotRefs.current[index] = node;
              }}
            />
          ))}
        </div>

        <span aria-hidden="true" className={styles.handle} ref={handleRef}>
          <span className={styles.handleCore} />
        </span>
      </div>

      <span className={styles.srOnly} id={descriptionId}>
        Vertical tilt {formatControlValue("rotateX", rotateX)}, horizontal tilt{" "}
        {formatControlValue("rotateY", rotateY)}. The handle follows the cursor while snapping the committed tilt
        values to the nearest dot.
      </span>
    </section>
  );
}
