"use client";

import { ChangeEvent, useRef, useState } from "react";

import { ImageInput } from "@/components/image-input";
import { TiltHandle } from "@/components/tilt-handle";
import { ValueSlider } from "@/components/value-slider";
import { CONTROL_LIMITS, formatControlValue } from "@/lib/editor";

import styles from "./page.module.css";

function formatPercent(value: number) {
  return `${Math.round(value)}%`;
}

function fmt(value: number) {
  return value % 1 === 0 ? `${value}` : value.toFixed(2);
}

const ZOOM_STEPS = ["Tiny", "Small", "Medium", "Large", "Huge"] as const;

export default function SliderPlaygroundPage() {
  const [value, setValue] = useState(68);
  const [stepped, setStepped] = useState(50);
  const [rotation, setRotation] = useState({ rotateX: -9, rotateY: 13 });
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  // Tilt handle tuning
  const [glowRadiusSteps, setGlowRadiusSteps] = useState(4.5);
  const [dotGlowAlpha, setDotGlowAlpha] = useState(1);
  const [dotDragScaleMax, setDotDragScaleMax] = useState(1.6);
  const [dotDragBaseScale, setDotDragBaseScale] = useState(0.72);
  const [dotIdleScaleMax, setDotIdleScaleMax] = useState(1.28);
  const [dotIdleScaleRadiusSteps, setDotIdleScaleRadiusSteps] = useState(2.15);
  const [waveDuration, setWaveDuration] = useState(200);
  const [copied, setCopied] = useState(false);

  function handleFile(file: File) {
    if (!file.type.startsWith("image/")) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setImageUrl(url);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    handleFile(file);
    event.target.value = "";
  }

  function copyValues() {
    const text = [
      `const GLOW_RADIUS_STEPS = ${fmt(glowRadiusSteps)};`,
      `const DOT_GLOW_ALPHA = ${fmt(dotGlowAlpha)};`,
      `const DOT_DRAG_SCALE_MAX = ${fmt(dotDragScaleMax)};`,
      `const DOT_DRAG_BASE_SCALE = ${fmt(dotDragBaseScale)};`,
      `const DOT_IDLE_SCALE_MAX = ${fmt(dotIdleScaleMax)};`,
      `const DOT_IDLE_SCALE_RADIUS_STEPS = ${fmt(dotIdleScaleRadiusSteps)};`,
      `// waveDuration = ${fmt(waveDuration)}ms`,
    ].join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <main className={styles.page}>
      <div style={{ width: "min(100%, 280px)" }}>
        <ImageInput
          imageUrl={imageUrl}
          onFileChange={handleFileChange}
          onFileDrop={handleFile}
          onRemove={() => {
            if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = null;
            setImageUrl(null);
          }}
        />
      </div>

      <ValueSlider
        ariaLabel="Value"
        formatValue={formatPercent}
        label="Zoom"
        max={100}
        min={0}
        value={value}
        onChange={setValue}
      />

      <ValueSlider
        ariaLabel="Size preset"
        label="Size"
        max={100}
        min={0}
        stepLabels={[...ZOOM_STEPS]}
        value={stepped}
        onChange={setStepped}
      />

      <section className={styles.handleCard}>
        <TiltHandle
          ariaLabel="Tilt handle test"
          label="Tilt Handle"
          rotateX={rotation.rotateX}
          rotateXRange={CONTROL_LIMITS.rotateX}
          rotateY={rotation.rotateY}
          rotateYRange={CONTROL_LIMITS.rotateY}
          onChange={setRotation}
          glowRadiusSteps={glowRadiusSteps}
          dotGlowAlpha={dotGlowAlpha}
          dotDragScaleMax={dotDragScaleMax}
          dotDragBaseScale={dotDragBaseScale}
          dotIdleScaleMax={dotIdleScaleMax}
          dotIdleScaleRadiusSteps={dotIdleScaleRadiusSteps}
          waveDuration={waveDuration}
        />

        <div className={styles.handleValues}>
          <span className={styles.valuePill}>{formatControlValue("rotateX", rotation.rotateX)}</span>
          <span className={styles.valuePill}>{formatControlValue("rotateY", rotation.rotateY)}</span>
        </div>
      </section>

      <section className={styles.tuningCard}>
        <div className={styles.tuningHeader}>
          <h3 className={styles.tuningTitle}>Dot Tuning</h3>
          <button className={`${styles.copyButton} ${copied ? styles.copyButtonDone : ""}`} type="button" onClick={copyValues}>
            {copied ? "Copied!" : "Copy Values"}
          </button>
        </div>
        <div className={styles.tuningSliders}>
          <ValueSlider ariaLabel="Glow radius" label="Glow Radius" min={0.5} max={10} step={0.1} value={glowRadiusSteps} formatValue={fmt} onChange={setGlowRadiusSteps} />
          <ValueSlider ariaLabel="Glow alpha" label="Glow Alpha" min={0} max={1} step={0.01} value={dotGlowAlpha} formatValue={fmt} onChange={setDotGlowAlpha} />
          <ValueSlider ariaLabel="Drag scale max" label="Drag Scale Max" min={1} max={4} step={0.05} value={dotDragScaleMax} formatValue={fmt} onChange={setDotDragScaleMax} />
          <ValueSlider ariaLabel="Drag base scale" label="Drag Base Scale" min={0.2} max={1} step={0.02} value={dotDragBaseScale} formatValue={fmt} onChange={setDotDragBaseScale} />
          <ValueSlider ariaLabel="Idle scale max" label="Idle Scale Max" min={1} max={2.5} step={0.02} value={dotIdleScaleMax} formatValue={fmt} onChange={setDotIdleScaleMax} />
          <ValueSlider ariaLabel="Idle radius" label="Idle Radius" min={0.5} max={6} step={0.05} value={dotIdleScaleRadiusSteps} formatValue={fmt} onChange={setDotIdleScaleRadiusSteps} />
          <ValueSlider ariaLabel="Wave duration" label="Wave Duration" min={50} max={800} step={10} value={waveDuration} formatValue={(v) => `${v}ms`} onChange={setWaveDuration} />
        </div>
      </section>
    </main>
  );
}
