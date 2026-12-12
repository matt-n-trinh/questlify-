"use client";
import { useEffect, useState } from "react";

export function Install() {
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const check = () => setInstalled(media.matches);
    check();
    media.addEventListener("change", check);
    return () => media.removeEventListener("change", check);
  }, []);
  if (installed) return null;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium text-accent">
        Add Questlify to your home screen
      </summary>
      <p className="q-note mt-2">iPhone or iPad · Open in Safari, tap Share, then Add to Home Screen.</p>
      <p className="q-note mt-2">Android · Open in Chrome, tap ⋮, then Add to Home screen or Install app.</p>
    </details>
  );
}
