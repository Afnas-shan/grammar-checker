import { ImageResponse } from "next/og";
import { ICON_DATA_URI } from "@/lib/icon-art";

export const alt = "Grammar Checker — your free, open-source writing assistant";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          background:
            "radial-gradient(circle at 25% 50%, #0b3d2e 0%, #06231c 55%, #04150f 100%)",
          padding: "65px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <img
          src={ICON_DATA_URI}
          width={500}
          height={500}
          alt=""
          style={{ borderRadius: 90 }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginLeft: 70,
            maxWidth: 480,
          }}
        >
          <div
            style={{
              color: "#f5c86b",
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: 4,
              textTransform: "uppercase",
            }}
          >
            Free · Open Source
          </div>
          <div
            style={{
              color: "#ffffff",
              fontSize: 88,
              fontWeight: 800,
              lineHeight: 1.05,
              marginTop: 18,
            }}
          >
            Grammar Checker
          </div>
          <div
            style={{
              color: "#cfe8dc",
              fontSize: 36,
              lineHeight: 1.35,
              marginTop: 24,
            }}
          >
            Your free, open-source writing assistant. Bring your own AI key.
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
