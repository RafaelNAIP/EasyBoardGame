import { ImageResponse } from "next/og";
import { IMAGE_COLORS as C } from "@/lib/ui/brand-colors";
import { DiceMark } from "./dice-mark";

/**
 * V4 · the site icon as a PNG (user's choice: the orange dice): the dice on the slightly lighter
 * table top, filling most of the square so it still reads at 16px in a tab.
 */
export function iconImage(size: number): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: C.muted,
          borderRadius: size >= 64 ? size * 0.22 : size * 0.18,
        }}
      >
        <DiceMark size={Math.round(size * 0.78)} color={C.primary} strokeWidth={2.6} />
      </div>
    ),
    { width: size, height: size },
  );
}
