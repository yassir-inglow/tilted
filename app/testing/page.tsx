"use client";

import { type ChangeEvent, type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { ImageInput } from "@/components/image-input";
import { TestingOverlay } from "@/components/testing-overlay";
import { TiltHandle } from "@/components/tilt-handle";
import { ValueSlider } from "@/components/value-slider";
import { CONTROL_LIMITS, DEFAULT_EDITOR_STATE } from "@/lib/editor";

import styles from "./page.module.css";

type TestingComponentId = "image-input" | "slider" | "step-slider" | "tilt-handle";

type TestingCard = {
  id: TestingComponentId;
  title: string;
};

const TESTING_CARDS: TestingCard[] = [
  { id: "image-input", title: "Image Input" },
  { id: "slider", title: "Value Slider" },
  { id: "step-slider", title: "Step Slider" },
  { id: "tilt-handle", title: "Tilt Handle" },
];

const STEP_LABELS = ["Tiny", "Small", "Medium", "Large", "Huge"] as const;

function CardShell({
  children,
  title,
  onClick,
}: {
  children: ReactNode;
  title: string;
  onClick: () => void;
}) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onClick();
    }
  }

  return (
    <div
      className={styles.card}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={handleKeyDown}
    >
      <div className={styles.cardPreview}>{children}</div>
      <p className={styles.cardTitle}>{title}</p>
    </div>
  );
}

function SimpleFrame({
  children,
  tint = "#111111",
}: {
  children?: ReactNode;
  tint?: string;
}) {
  return (
    <div className={styles.simpleFrameShell}>
      <div className={styles.simpleFrame} style={{ background: tint }}>
        {children}
      </div>
    </div>
  );
}

export default function TestingPage() {
  const [activeCardId, setActiveCardId] = useState<TestingComponentId | null>(null);
  const [sliderValue, setSliderValue] = useState(68);
  const [stepSliderValue, setStepSliderValue] = useState(50);
  const [rotation, setRotation] = useState({
    rotateX: DEFAULT_EDITOR_STATE.rotateX,
    rotateY: DEFAULT_EDITOR_STATE.rotateY,
  });
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const activeCard = useMemo(
    () => TESTING_CARDS.find((card) => card.id === activeCardId) ?? null,
    [activeCardId],
  );

  function handlePreviewFileChange(_event: ChangeEvent<HTMLInputElement>) {
    return;
  }

  function handlePreviewFileDrop(_file: File) {
    return;
  }

  function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const nextUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextUrl;
    setImageUrl(nextUrl);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    handleFile(file);
    event.target.value = "";
  }

  function clearImage() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    setImageUrl(null);
  }

  function renderOverlayContent() {
    if (!activeCard) {
      return null;
    }

    if (activeCard.id === "image-input") {
      return (
        <div className={styles.overlayCenter}>
          <div className={styles.overlayNarrow}>
            <ImageInput
              imageUrl={imageUrl}
              onFileChange={handleFileChange}
              onFileDrop={handleFile}
              onRemove={clearImage}
            />
          </div>
        </div>
      );
    }

    if (activeCard.id === "slider") {
      return (
        <div className={styles.overlayCenter}>
          <div className={styles.overlayNarrow}>
            <ValueSlider
              ariaLabel="Zoom"
              label="Zoom"
              max={100}
              min={0}
              value={sliderValue}
              onChange={setSliderValue}
            />
          </div>
        </div>
      );
    }

    if (activeCard.id === "step-slider") {
      return (
        <div className={styles.overlayCenter}>
          <div className={styles.overlayNarrow}>
            <ValueSlider
              ariaLabel="Size"
              label="Size"
              max={100}
              min={0}
              stepLabels={[...STEP_LABELS]}
              value={stepSliderValue}
              onChange={setStepSliderValue}
            />
          </div>
        </div>
      );
    }

    return (
      <SimpleFrame tint="#151515">
        <div className={styles.handleOverlay}>
          <TiltHandle
            ariaLabel="Tilt handle"
            label="Tilt Handle"
            rotateX={rotation.rotateX}
            rotateXRange={CONTROL_LIMITS.rotateX}
            rotateY={rotation.rotateY}
            rotateYRange={CONTROL_LIMITS.rotateY}
            onChange={setRotation}
          />
        </div>
      </SimpleFrame>
    );
  }

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Component Testing</h1>

      <section className={styles.grid} aria-label="Component testing cards">
        <CardShell title="Image Input" onClick={() => setActiveCardId("image-input")}>
          <div className={styles.previewNoPointer}>
            <ImageInput
              imageUrl={imageUrl}
              onFileChange={handlePreviewFileChange}
              onFileDrop={handlePreviewFileDrop}
              onRemove={() => undefined}
            />
          </div>
        </CardShell>

        <CardShell title="Value Slider" onClick={() => setActiveCardId("slider")}>
          <div className={styles.previewNoPointer}>
            <ValueSlider
              ariaLabel="Preview zoom"
              label="Zoom"
              max={100}
              min={0}
              value={sliderValue}
              onChange={() => undefined}
            />
          </div>
        </CardShell>

        <CardShell title="Step Slider" onClick={() => setActiveCardId("step-slider")}>
          <div className={styles.previewNoPointer}>
            <ValueSlider
              ariaLabel="Preview size"
              label="Size"
              max={100}
              min={0}
              stepLabels={[...STEP_LABELS]}
              value={stepSliderValue}
              onChange={() => undefined}
            />
          </div>
        </CardShell>

        <CardShell title="Tilt Handle" onClick={() => setActiveCardId("tilt-handle")}>
          <div className={styles.previewNoPointer}>
            <SimpleFrame tint="#141414">
              <div className={styles.handleCardPreview}>
                <TiltHandle
                  ariaLabel="Preview tilt handle"
                  label="Tilt Handle"
                  rotateX={rotation.rotateX}
                  rotateXRange={CONTROL_LIMITS.rotateX}
                  rotateY={rotation.rotateY}
                  rotateYRange={CONTROL_LIMITS.rotateY}
                  onChange={() => undefined}
                />
              </div>
            </SimpleFrame>
          </div>
        </CardShell>
      </section>

      {activeCard ? (
        <TestingOverlay title={activeCard.title} onClose={() => setActiveCardId(null)}>
          {renderOverlayContent()}
        </TestingOverlay>
      ) : null}
    </main>
  );
}
