import { encode } from "uqr";

// No "server-only" import: scripts/convite.ts (run by tsx) uses this too.

const QUIET_ZONE = 4;

/**
 * A printable QR code as SVG text, made locally (never an outside service: the link carries the
 * invite's secret code). White background, a 4-module quiet zone, error correction M, and a size of
 * 10 cm square, which scans fine from a counter or a wall; being a vector it prints larger without blur.
 */
export function inviteQrSvg(text: string): string {
  if (text === "") throw new Error("QR code needs a non-empty text");
  const { data: modules, size: side } = encode(text, { ecc: "M", border: 0 });
  const size = side + QUIET_ZONE * 2;
  const squares: string[] = [];
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) squares.push(`M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`);
    }),
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="10cm" height="10cm" shape-rendering="crispEdges">` +
    `<rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="${squares.join("")}"/></svg>\n`
  );
}
