"use client";

import { type ReactNode, useEffect } from "react";

import styles from "./testing-overlay.module.css";

type TestingOverlayProps = {
  children: ReactNode;
  onClose: () => void;
  title: string;
};

export function TestingOverlay({ children, onClose, title }: TestingOverlayProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="testing-overlay-title">
      <button className={styles.backdrop} type="button" aria-label="Close overlay" onClick={onClose} />
      <div className={styles.panel}>
        <div className={styles.header}>
          <h2 className={styles.title} id="testing-overlay-title">
            {title}
          </h2>
          <button className={styles.closeButton} type="button" aria-label="Close overlay" onClick={onClose}>
            <span className={styles.closeIcon} aria-hidden="true">
              ×
            </span>
          </button>
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
