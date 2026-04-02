"use client";

import { ChangeEvent, useEffect, useState } from "react";

import { ImageInput } from "@/components/image-input";
import { TiltHandle } from "@/components/tilt-handle";
import { ValueSlider } from "@/components/value-slider";
import {
  CONTROL_LIMITS,
  EditorState,
  formatControlValue,
  normalizeHexColor,
} from "@/lib/editor";

import styles from "./control-panel.module.css";

type ControlPanelProps = {
  editorState: EditorState;
  isExporting: boolean;
  onChange: (patch: Partial<EditorState>) => void;
  onColorPickerOpenChange: (isOpen: boolean) => void;
  onExport: () => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onFileDrop: (file: File) => void;
  onResetControls: () => void;
  onClearImage: () => void;
};

const CONTROL_COPY: Array<{
  key: keyof typeof CONTROL_LIMITS;
  label: string;
}> = [
  {
    key: "panX",
    label: "Position X",
  },
  {
    key: "panY",
    label: "Position Y",
  },
  {
    key: "zoom",
    label: "Perspective",
  },
  {
    key: "imageZoom",
    label: "Zoom",
  },
  {
    key: "blurStrength",
    label: "Blur",
  },
];

export function ControlPanel({
  editorState,
  isExporting,
  onChange,
  onColorPickerOpenChange,
  onExport,
  onFileChange,
  onFileDrop,
  onResetControls: _onResetControls,
  onClearImage,
}: ControlPanelProps) {
  const [colorInputValue, setColorInputValue] = useState(editorState.frameColor);

  useEffect(() => {
    setColorInputValue(editorState.frameColor);
  }, [editorState.frameColor]);

  function handleColorInput(value: string) {
    setColorInputValue(value);

    const normalizedColor = normalizeHexColor(value);
    if (!normalizedColor) {
      return;
    }

    onChange({
      frameColor: normalizedColor,
    });
  }

  function handleColorPickerChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    setColorInputValue(event.target.value);

    handleColorInput(event.target.value);
    onColorPickerOpenChange(false);

    requestAnimationFrame(() => {
      input.blur();
    });
  }

  return (
    <aside className={styles.panel}>
      <div className={styles.panelBody}>
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Image</h3>
          <ImageInput
            imageUrl={editorState.imageUrl}
            onFileChange={onFileChange}
            onFileDrop={onFileDrop}
            onRemove={onClearImage}
          />
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Background color</h3>
          <div className={styles.colorRow}>
            <input
              aria-label="Frame color picker"
              className={styles.colorSwatch}
              type="color"
              value={editorState.frameColor}
              onBlur={() => onColorPickerOpenChange(false)}
              onChange={handleColorPickerChange}
              onFocus={() => onColorPickerOpenChange(true)}
              onPointerDown={(event) => event.stopPropagation()}
            />

            <input
              aria-label="Frame color"
              className={styles.colorText}
              type="text"
              value={colorInputValue}
              onBlur={() => setColorInputValue(editorState.frameColor)}
              onChange={(event) => handleColorInput(event.target.value)}
            />
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>3D Rotation</h3>
          <TiltHandle
            ariaLabel="Rotation control"
            label={null}
            rotateX={editorState.rotateX}
            rotateXRange={CONTROL_LIMITS.rotateX}
            rotateY={editorState.rotateY}
            rotateYRange={CONTROL_LIMITS.rotateY}
            onChange={({ rotateX, rotateY }) => onChange({ rotateX, rotateY })}
          />
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Controls</h3>
          <div className={styles.controls}>
          {CONTROL_COPY.map(({ key, label }) => {
            const range = CONTROL_LIMITS[key];
            const value = editorState[key];

            return (
              <ValueSlider
                ariaLabel={label}
                formatValue={(nextValue) => formatControlValue(key, nextValue)}
                key={key}
                label={label}
                max={range.max}
                min={range.min}
                step={range.step}
                value={value}
                onChange={(nextValue) =>
                  onChange({
                    [key]: nextValue,
                  })
                }
              />
            );
          })}
          </div>
        </section>
      </div>

      <div className={styles.footer}>
        <button
          className={styles.primaryButton}
          type="button"
          onClick={onExport}
          disabled={!editorState.imageUrl || isExporting}
        >
          {isExporting ? "Rendering Png..." : "Download Png"}
        </button>
      </div>
    </aside>
  );
}
