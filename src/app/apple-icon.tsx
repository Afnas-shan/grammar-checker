import { ImageResponse } from "next/og";
import { ICON_DATA_URI } from "@/lib/icon-art";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <img src={ICON_DATA_URI} width={180} height={180} alt="" />
    ),
    { ...size },
  );
}
