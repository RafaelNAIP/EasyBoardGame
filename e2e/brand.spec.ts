import { LOCALES, expect, test } from "./fixtures";
import exemplo from "../manuais/exemplo/meta.json" with { type: "json" };

// V4 (user's choice, 2026-12-10): the site icon (tab and iPhone home screen) and the share image
// (Open Graph), one per language under /<locale>/ (the language middleware would redirect a
// root /icon). Each must point to a real PNG.
for (const { locale, messages } of LOCALES) {
  test(`ícone e imagem de compartilhamento em ${locale}`, async ({ page, request }) => {
    for (const path of [`/${locale}`, `/${locale}/jogo/${exemplo.id}`]) {
      await page.goto(path);
      // In a browser, Next 15 streams the metadata tags into <body>; bots get them in <head>
      // (checked below). So the browser check looks at the whole page.
      const head = page.locator("html");

      const icon = await head.locator('link[rel="icon"][type="image/png"]').getAttribute("href");
      const apple = await head.locator('link[rel="apple-touch-icon"]').getAttribute("href");
      const og = await head.locator('meta[property="og:image"]').getAttribute("content");
      expect(new URL(icon!, page.url()).pathname).toBe(`/${locale}/icon`);
      expect(new URL(apple!, page.url()).pathname).toBe(`/${locale}/apple-icon`);
      expect(new URL(og!, page.url()).pathname).toBe(`/${locale}/opengraph-image`);
      await expect(head.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
      await expect(head.locator('meta[property="og:image:height"]')).toHaveAttribute("content", "630");
      await expect(head.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", messages.og.alt);

      for (const [href, size] of [[icon!, 32], [apple!, 180]] as const) {
        const res = await request.get(new URL(href, page.url()).pathname);
        expect(res.status()).toBe(200);
        expect(res.headers()["content-type"]).toBe("image/png");
        const png = await res.body();
        // PNG header: width and height are big-endian at bytes 16 and 20.
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
      }
      const ogRes = await request.get(new URL(og!).pathname);
      expect(ogRes.status()).toBe(200);
      expect(ogRes.headers()["content-type"]).toBe("image/png");
      const ogPng = await ogRes.body();
      expect([ogPng.readUInt32BE(16), ogPng.readUInt32BE(20)]).toEqual([1200, 630]);

      // What a social network's crawler reads: the share image in <head>, as an absolute URL.
      const html = await (await request.get(path, { headers: { "user-agent": "facebookexternalhit/1.1" } })).text();
      const headHtml = html.slice(0, html.indexOf("</head>"));
      expect(headHtml).toMatch(new RegExp(`<meta property="og:image" content="https?://[^"]+/${locale}/opengraph-image"`));
    }
  });
}
