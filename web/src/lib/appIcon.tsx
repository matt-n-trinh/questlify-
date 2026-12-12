import { ImageResponse } from "next/og";

export function appIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          alignItems: "center",
          justifyContent: "center",
          background: "#0055b7",
        }}
      >
        <svg width={size} height={size} viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="31" fill="none" stroke="#fff" strokeWidth="7" />
          <path d="M50 25 L57 43 L75 50 L57 57 L50 75 L43 57 L25 50 L43 43 Z" fill="#ffbf23" />
        </svg>
      </div>
    ),
    { width: size, height: size }
  );
}
