import { ImageResponse } from "next/og";
import { formatClock } from "@/lib/config";
import { getSiteConfig } from "@/lib/site-config";

export const alt = "A countdown is waiting for you";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Emoji would need a remote font at render time; the preview card skips them.
function withoutEmoji(value: string): string {
  return value
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export default async function OpengraphImage() {
  const config = await getSiteConfig();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#ffffff",
          color: "#0a0a0a",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 360,
            height: 360,
            borderRadius: 360,
            border: "10px solid #0a0a0a",
            fontSize: 90,
            letterSpacing: -2,
          }}
        >
          {formatClock(config.countdownSeconds)}
        </div>
        <div style={{ marginTop: 44, fontSize: 50, letterSpacing: -1, maxWidth: 1040, textAlign: "center" }}>
          {withoutEmoji(config.siteTitle) || "A little surprise is waiting"}
        </div>
      </div>
    ),
    size,
  );
}
