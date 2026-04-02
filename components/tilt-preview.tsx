"use client";

import { PointerEvent, useEffect, useRef, useState } from "react";

import { clampValue, deriveSceneMetrics, EditorState, getDragPan } from "@/lib/editor";
import { disposeFrameCanvas, getPreviewOverflow, renderFrameToCanvas } from "@/lib/frame-renderer";

import styles from "./tilt-preview.module.css";

const PREVIEW_SIDE_GUTTER = 44;
const PREVIEW_VERTICAL_GUTTER = 28;

type TiltPreviewProps = {
  editorState: EditorState;
  interactionLocked?: boolean;
  onChange: (patch: Partial<EditorState>) => void;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  panX: number;
  panY: number;
};

type FrameCanvasProps = {
  displayScene: ReturnType<typeof deriveSceneMetrics>;
  editorState: EditorState;
  isDragging: boolean;
};

function FrameCanvas({ displayScene, editorState, isDragging }: FrameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const [isDragIdle, setIsDragIdle] = useState(false);
  const overflowPadding = getPreviewOverflow(displayScene);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !editorState.imageUrl) {
      return;
    }

    const useInteractiveQuality = isDragging && !isDragIdle;
    renderFrameToCanvas({
      canvas,
      editorState,
      overflowPadding,
      quality: useInteractiveQuality ? "interactive" : "full",
      scene: displayScene,
    })
      .catch((error) => {
        console.error("Frame preview render failed.", error);
      });
  }, [
    editorState.blurStrength,
    editorState.frameColor,
    editorState.frameHeight,
    editorState.frameWidth,
    editorState.imageUrl,
    editorState.imageZoom,
    editorState.rotateX,
    editorState.rotateY,
    editorState.sourceHeight,
    editorState.sourceWidth,
    displayScene,
    overflowPadding,
    isDragging,
    isDragIdle,
  ]);

  useEffect(() => {
    return () => {
      disposeFrameCanvas(canvasRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isDragging) {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      setIsDragIdle(false);
      return;
    }

    setIsDragIdle(false);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }

    idleTimerRef.current = window.setTimeout(() => {
      setIsDragIdle(true);
      idleTimerRef.current = null;
    }, 90);

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [
    editorState.panX,
    editorState.panY,
    editorState.rotateX,
    editorState.rotateY,
    editorState.imageZoom,
    editorState.zoom,
    isDragging,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className={styles.frameCanvas}
      style={{
        width: displayScene.fittedFrame.width + overflowPadding * 2,
        height: displayScene.fittedFrame.height + overflowPadding * 2,
      }}
    />
  );
}

export function TiltPreview({
  editorState,
  interactionLocked = false,
  onChange,
}: TiltPreviewProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const pendingAnglesRef = useRef<Partial<EditorState> | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHoveringFrame, setIsHoveringFrame] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const displayScene = deriveSceneMetrics(editorState, stageSize, { allowScaleUp: true });
  const sceneWidth = displayScene.fittedFrame.width;
  const sceneHeight = displayScene.fittedFrame.height;

  function isInsideExportFrame(clientX: number, clientY: number) {
    const scene = sceneRef.current;
    if (!scene) return false;
    const rect = scene.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const halfW = displayScene.fittedFrame.width / 2;
    const halfH = displayScene.fittedFrame.height / 2;
    return (
      clientX >= centerX - halfW &&
      clientX <= centerX + halfW &&
      clientY >= centerY - halfH &&
      clientY <= centerY + halfH
    );
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    const updateSize = (width: number, height: number) => {
      const nextWidth = Math.max(0, Math.round(width - PREVIEW_SIDE_GUTTER * 2));
      const nextHeight = Math.max(0, Math.round(height - PREVIEW_VERTICAL_GUTTER * 2));

      setStageSize((current) =>
        current.width === nextWidth && current.height === nextHeight
          ? current
          : { width: nextWidth, height: nextHeight },
      );
    };

    updateSize(viewport.clientWidth, viewport.clientHeight);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      updateSize(entry.contentRect.width, entry.contentRect.height);
    });

    resizeObserver.observe(viewport);

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  const editorStateRef = useRef(editorState);
  editorStateRef.current = editorState;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    function onWheel(event: globalThis.WheelEvent) {
      const state = editorStateRef.current;
      if (!state.imageUrl) return;

      const scene = sceneRef.current;
      if (!scene) return;
      const rect = scene.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const halfW = rect.width / 2;
      const halfH = rect.height / 2;
      if (
        event.clientX < centerX - halfW ||
        event.clientX > centerX + halfW ||
        event.clientY < centerY - halfH ||
        event.clientY > centerY + halfH
      ) {
        return;
      }

      event.preventDefault();
      const zoomDelta = event.deltaY > 0 ? -0.05 : 0.05;
      const newZoom = clampValue(state.imageZoom + zoomDelta, "imageZoom");
      onChangeRef.current({ imageZoom: newZoom });
    }

    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, []);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!editorState.imageUrl || interactionLocked) {
      return;
    }

    if (!isInsideExportFrame(event.clientX, event.clientY)) {
      return;
    }

    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: editorState.panX,
      panY: editorState.panY,
    };

    pendingAnglesRef.current = null;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const inside = isInsideExportFrame(event.clientX, event.clientY);
    if (inside !== isHoveringFrame) {
      setIsHoveringFrame(inside);
    }

    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    pendingAnglesRef.current = getDragPan(
      event.clientX - dragState.startX,
      event.clientY - dragState.startY,
      dragState.panX,
      dragState.panY,
      displayScene.fittedFrame.width,
      displayScene.fittedFrame.height,
    );

    if (dragFrameRef.current !== null) {
      return;
    }

    dragFrameRef.current = window.requestAnimationFrame(() => {
      dragFrameRef.current = null;

      if (pendingAnglesRef.current) {
        onChange(pendingAnglesRef.current);
      }
    });
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (dragStateRef.current?.pointerId !== event.pointerId) {
      return;
    }

    if (dragFrameRef.current !== null) {
      window.cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = null;
    }

    if (pendingAnglesRef.current) {
      onChange(pendingAnglesRef.current);
      pendingAnglesRef.current = null;
    }

    dragStateRef.current = null;
    setIsDragging(false);
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  useEffect(() => {
    return () => {
      if (dragFrameRef.current !== null) {
        window.cancelAnimationFrame(dragFrameRef.current);
      }
    };
  }, []);

  return (
    <section className={styles.previewShell} style={{ backgroundColor: editorState.frameColor }}>
      <div className={styles.stage} style={{ backgroundColor: editorState.frameColor }}>
        <div
          ref={viewportRef}
          className={`${styles.viewportSafeArea} ${isDragging ? styles.stageDragging : isHoveringFrame ? styles.stagePanning : ""}`}
          onContextMenu={(event) => {
            if (dragStateRef.current) {
              event.preventDefault();
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          {editorState.imageUrl ? (
            <div
              ref={sceneRef}
              className={styles.previewScene}
              style={{
                width: sceneWidth,
                height: sceneHeight,
              }}
            >
              <div
                aria-hidden="true"
                className={styles.floorField}
                style={{
                  width: displayScene.floorField.width,
                  height: displayScene.floorField.height,
                  opacity: displayScene.floorField.opacity,
                  filter: `blur(${displayScene.floorField.blur}px)`,
                  transform: `translate(-50%, -50%) translate(${displayScene.floorField.offsetX}px, ${displayScene.floorField.offsetY}px) rotate(${displayScene.floorField.angle}deg)`,
                }}
              />
              <div
                aria-hidden="true"
                className={styles.contactShadow}
                style={{
                  width: displayScene.contactShadow.width,
                  height: displayScene.contactShadow.height,
                  opacity: displayScene.contactShadow.opacity,
                  filter: `blur(${displayScene.contactShadow.blur}px)`,
                  transform: `translate(-50%, -50%) translate(${displayScene.contactShadow.offsetX}px, ${displayScene.contactShadow.offsetY}px) rotate(${displayScene.contactShadow.angle}deg)`,
                }}
              />

              <FrameCanvas
                displayScene={displayScene}
                editorState={editorState}
                isDragging={isDragging}
              />

              <div
                aria-hidden="true"
                className={styles.exportGuide}
                style={{
                  width: displayScene.fittedFrame.width,
                  height: displayScene.fittedFrame.height,
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
