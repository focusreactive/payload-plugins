"use client";

import { useEffect } from "react";

import { previewFrame, sandboxFrame } from "../lib/previewFrame.js";

// Payload mounts the frame again when the preview is toggled or resized.
export const useSandboxedPreview = () => {
  useEffect(() => {
    const sandboxPreview = () => {
      const frame = previewFrame();
      if (frame) {
        sandboxFrame(frame);
      }
    };
    sandboxPreview();
    const observer = new MutationObserver(sandboxPreview);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
};
