"use client";

import dynamic from "next/dynamic";

// The app relies on browser-only APIs (Mapbox, geolocation, localStorage), so render it client-side.
const AppShell = dynamic(() => import("./AppShell").then((m) => m.AppShell), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-bg text-muted">
      <div className="flex items-center gap-3 text-sm">
        <span className="size-2 animate-pulse rounded-full bg-accent" /> Loading campus…
      </div>
    </div>
  ),
});

export function ClientApp() {
  return <AppShell />;
}
