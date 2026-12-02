"use client";

import { useEffect } from "react";

export function Pwa() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    const iosNavigator = navigator as Navigator & { standalone?: boolean };
    if (!window.matchMedia("(display-mode: standalone)").matches && !iosNavigator.standalone) return;

    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const originalContent = viewport?.content;
    if (viewport && originalContent) {
      viewport.content = `${originalContent}, maximum-scale=1, user-scalable=no`;
    }

    // WebKit can handle a pinch as a native gesture even with viewport limits.
    const preventZoom = (event: Event) => event.preventDefault();
    document.addEventListener("gesturestart", preventZoom, { passive: false });

    return () => {
      if (viewport && originalContent) viewport.content = originalContent;
      document.removeEventListener("gesturestart", preventZoom);
    };
  }, []);

  return null;
}
