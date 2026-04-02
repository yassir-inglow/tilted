"use client";

import { ChangeEvent, DragEvent, useState } from "react";

import styles from "./image-input.module.css";

type ImageInputProps = {
  imageUrl: string | null;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onFileDrop: (file: File) => void;
  onRemove?: () => void;
};

export function ImageInput({ imageUrl, onFileChange, onFileDrop, onRemove }: ImageInputProps) {
  const [isDragActive, setIsDragActive] = useState(false);

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragActive(false);

    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileDrop(file);
    }
  }

  if (imageUrl) {
    return (
      <div className={styles.uploadZone}>
        <img src={imageUrl} alt="Uploaded preview" className={styles.preview} />
        <div className={styles.imageOverlay}>
          <label className={styles.overlayButton}>
            <input
              accept="image/png,image/jpeg,image/webp"
              className={styles.input}
              type="file"
              onChange={onFileChange}
            />
            Change
          </label>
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
    <label
      className={`${styles.uploadZone} ${isDragActive ? styles.uploadZoneActive : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        accept="image/png,image/jpeg,image/webp"
        className={styles.input}
        type="file"
        onChange={onFileChange}
      />
      <span aria-hidden="true" className={styles.uploadGlyph}>
        ↗
      </span>
      <span className={styles.uploadCopy}>Drag and Drop or browse files</span>
    </label>
  );
}
