"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";

import { ControlPanel } from "@/components/control-panel";
import { TiltPreview } from "@/components/tilt-preview";
import {
  clampFrameDimension,
  clampValue,
  CONTROL_LIMITS,
  DEFAULT_EDITOR_STATE,
  EditorState,
} from "@/lib/editor";
import { exportFrameToPng } from "@/lib/frame-renderer";

import styles from "./editor-app.module.css";

type ImageDimensions = {
  width: number;
  height: number;
};

export function EditorApp() {
  const [editorState, setEditorState] = useState<EditorState>(DEFAULT_EDITOR_STATE);
  const [isExporting, setIsExporting] = useState(false);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  function updateControls(patch: Partial<EditorState>) {
    setEditorState((current) => {
      const nextState = { ...current, ...patch };

      nextState.frameWidth = clampFrameDimension(nextState.frameWidth, "width");
      nextState.frameHeight = clampFrameDimension(nextState.frameHeight, "height");

      for (const key of Object.keys(CONTROL_LIMITS) as Array<keyof typeof CONTROL_LIMITS>) {
        nextState[key] = clampValue(nextState[key], key);
      }

      return nextState;
    });
  }

  async function readImageDimensions(url: string): Promise<ImageDimensions> {
    return await new Promise((resolve, reject) => {
      const image = new window.Image();

      image.onload = () => {
        resolve({
          width: image.naturalWidth || DEFAULT_EDITOR_STATE.sourceWidth,
          height: image.naturalHeight || DEFAULT_EDITOR_STATE.sourceHeight,
        });
      };

      image.onerror = () => {
        reject(new Error("Unable to read image dimensions."));
      };

      image.src = url;
    });
  }

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    updateControls({
      imageUrl: nextUrl,
    });

    try {
      const dimensions = await readImageDimensions(nextUrl);

      updateControls({
        sourceWidth: dimensions.width,
        sourceHeight: dimensions.height,
      });
    } catch {
      updateControls({
        sourceWidth: DEFAULT_EDITOR_STATE.sourceWidth,
        sourceHeight: DEFAULT_EDITOR_STATE.sourceHeight,
      });
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    await handleFile(file);
    event.target.value = "";
  }

  function resetControls() {
    updateControls({
      rotateX: DEFAULT_EDITOR_STATE.rotateX,
      rotateY: DEFAULT_EDITOR_STATE.rotateY,
      panX: DEFAULT_EDITOR_STATE.panX,
      panY: DEFAULT_EDITOR_STATE.panY,
      zoom: DEFAULT_EDITOR_STATE.zoom,
      imageZoom: DEFAULT_EDITOR_STATE.imageZoom,
      blurStrength: DEFAULT_EDITOR_STATE.blurStrength,
    });
  }

  function clearImage() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    updateControls({
      ...DEFAULT_EDITOR_STATE,
      imageUrl: null,
    });
  }

  async function handleExport() {
    if (!editorState.imageUrl) {
      return;
    }

    try {
      setIsExporting(true);
      await exportFrameToPng(editorState);
    } catch (error) {
      console.error("PNG export failed.", error);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <main className={styles.shell} style={{ backgroundColor: editorState.frameColor }}>
      <section className={styles.workspace} style={{ backgroundColor: editorState.frameColor }}>
        <ControlPanel
          editorState={editorState}
          isExporting={isExporting}
          onChange={updateControls}
          onColorPickerOpenChange={setIsColorPickerOpen}
          onExport={handleExport}
          onFileChange={handleFileChange}
          onFileDrop={handleFile}
          onResetControls={resetControls}
          onClearImage={clearImage}
        />

        <TiltPreview
          editorState={editorState}
          interactionLocked={isColorPickerOpen || isExporting}
          onChange={updateControls}
        />
      </section>
    </main>
  );
}
