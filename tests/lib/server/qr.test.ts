import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import { inviteQrSvg } from "@/lib/server/qr";

// Phase G4: the QR code is made locally (no outside service). The proof it opens the right link is to
// read the SVG back with an independent decoder (jsQR).

/** Rasterizes the SVG's modules (one "M x y h1 v1 h-1 z" square each) and decodes them. */
function decode(svg: string, scale = 8): string | null {
  const view = svg.match(/viewBox="0 0 (\d+) (\d+)"/)!;
  const size = Number(view[1]);
  const px = size * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255); // white, opaque
  for (const m of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    const [mx, my] = [Number(m[1]), Number(m[2])];
    for (let y = my * scale; y < (my + 1) * scale; y++) {
      for (let x = mx * scale; x < (mx + 1) * scale; x++) {
        const i = (y * px + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return jsQR(data, px, px)?.data ?? null;
}

const LINK = "https://easyboardgamevercelapp.vercel.app/convite/AbCdEfGhIjKlMnOpQrStUvWxYz012345";

describe("inviteQrSvg", () => {
  it("lido de volta por um decodificador, abre exatamente o link pedido", () => {
    expect(decode(inviteQrSvg(LINK))).toBe(LINK);
  });

  it("vale para links de tamanhos e domínios diferentes (local, curto, longo)", () => {
    for (const link of ["http://localhost:3100/convite/" + "a".repeat(32), "https://a.co/convite/" + "Z".repeat(32), LINK + "?x=" + "y".repeat(60)]) {
      expect(decode(inviteQrSvg(link))).toBe(link);
    }
  });

  it("um link diferente dá um QR diferente (não é um QR fixo)", () => {
    const a = inviteQrSvg(LINK);
    const b = inviteQrSvg(LINK.replace("Ab", "Ba"));
    expect(a).not.toBe(b);
    expect(decode(b)).toBe(LINK.replace("Ab", "Ba"));
  });

  it("é um SVG de verdade, com fundo branco, margem de 4 módulos e tamanho de impressão (10 cm)", () => {
    const svg = inviteQrSvg(LINK);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" /);
    expect(svg).toContain('width="10cm"');
    expect(svg).toContain('height="10cm"');
    expect(svg).toContain('<rect width="100%" height="100%" fill="#fff"/>');
    // No module may touch the 4-module quiet zone.
    const size = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)![1]);
    for (const m of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(4);
      expect(Number(m[2])).toBeGreaterThanOrEqual(4);
      expect(Number(m[1])).toBeLessThan(size - 4);
      expect(Number(m[2])).toBeLessThan(size - 4);
    }
  });

  it("sem script, sem link externo e sem o texto do link em claro (só os módulos)", () => {
    const svg = inviteQrSvg(LINK);
    expect(svg).not.toMatch(/<script|href=|xlink/i);
    expect(svg).not.toContain("convite/");
  });

  it("recusa texto vazio", () => {
    expect(() => inviteQrSvg("")).toThrow();
  });
});
