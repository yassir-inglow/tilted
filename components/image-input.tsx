"use client";

import { ChangeEvent, ClipboardEvent, DragEvent, KeyboardEvent, useRef, useState } from "react";

import styles from "./image-input.module.css";

type ImageInputProps = {
  imageUrl: string | null;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onFileDrop: (file: File) => void;
  onRemove?: () => void;
};

export function ImageInput({ imageUrl, onFileChange, onFileDrop, onRemove }: ImageInputProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  function openFilePicker() {
    inputRef.current?.click();
  }

  function handlePaste(event: ClipboardEvent<HTMLElement>) {
    const file = Array.from(event.clipboardData.items)
      .find((item) => item.kind === "file" && item.type.startsWith("image/"))
      ?.getAsFile();

    if (!file) {
      return;
    }

    event.preventDefault();
    onFileDrop(file);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openFilePicker();
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragActive(false);

    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileDrop(file);
    }
  }

  if (imageUrl) {
    return (
      <div
        className={styles.uploadZone}
        role="button"
        tabIndex={0}
        onDoubleClick={openFilePicker}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      >
        <img src={imageUrl} alt="Uploaded preview" className={styles.preview} />
        <input
          ref={inputRef}
          accept="image/png,image/jpeg,image/webp"
          className={styles.input}
          type="file"
          onChange={onFileChange}
        />
        <div className={styles.imageOverlay}>
          <button className={styles.overlayButton} type="button" onClick={openFilePicker}>
            Change
          </button>
          {onRemove && (
            <button
              className={styles.overlayButton}
              type="button"
              onClick={onRemove}
            >
              Remove
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${styles.uploadZone} ${isDragActive ? styles.uploadZoneActive : ""}`}
      role="button"
      tabIndex={0}
      onDoubleClick={openFilePicker}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
    >
      <input
        ref={inputRef}
        accept="image/png,image/jpeg,image/webp"
        className={styles.input}
        type="file"
        onChange={onFileChange}
      />
      <span className={styles.uploadCopy}>Double-click to browse or click here, then paste</span>
    </div>
  );
}
