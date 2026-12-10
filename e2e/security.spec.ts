import { LOCALES, expect, test } from "./fixtures";
import exemplo from "../manuais/exemplo/meta.json" with { type: "json" };

// Phase 8 (A1/D1): strict CSP with a per-request nonce, on the production build. The smoke spec
// already fails on any console error (a script blocked by the CSP shows up there); this spec
// checks the headers themselves and that every page is now rendered per request.

const FIXED_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
};

function nonceOf(csp: string | undefined): string | undefined {
  return csp?.match(/'nonce-([^']+)'/)?.[1];
}

test("página de jogo: CSP com nonce novo a cada visita e todo <script> com esse nonce", async ({ request }) => {
  const nonces: string[] = [];
  for (let i = 0; i < 2; i++) {
    const res = await request.get(`/pt-BR/jogo/${exemplo.id}`);
    expect(res.status()).toBe(200);
    const csp = res.headers()["content-security-policy"];
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
    const nonce = nonceOf(csp);
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    nonces.push(nonce!);

    const html = await res.text();
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    const withoutNonce = scripts.filter((tag) => !tag.includes(`nonce="${nonce}"`));
    expect(withoutNonce).toEqual([]);
  }
  expect(nonces[0]).not.toBe(nonces[1]);
});

test("cabeçalhos fixos nas páginas e na API", async ({ request }) => {
  for (const path of ["/en", "/api/jogos"]) {
    const headers = (await request.get(path)).headers();
    for (const [name, value] of Object.entries(FIXED_HEADERS)) expect(headers[name], `${path} ${name}`).toBe(value);
    expect(headers["permissions-policy"], path).toContain("camera=()");
  }
});

for (const { locale, messages } of LOCALES) {
  test.describe(() => {
    // The browser logs the 404 document itself as a failed resource.
    test.use({ allowedConsoleErrors: [/Failed to load resource: the server responded with a status of 404/] });

    test(`jogo inexistente continua 404 em ${locale}`, async ({ page }) => {
      const res = await page.goto(`/${locale}/jogo/nao-existe`);
      expect(res?.status()).toBe(404);
      await expect(page.getByText(messages.notFound.title)).toBeVisible();
    });

    // V3 "Aviso na mesa": the 404 page offers the catalog's games right there.
    test(`jogo inexistente oferece os jogos do catálogo em ${locale}`, async ({ page }) => {
      await page.goto(`/${locale}/jogo/nao-existe`);
      const list = page.getByRole("list", { name: messages.catalog.listLabel });
      await expect(list.getByRole("link", { name: exemplo.name })).toHaveAttribute(
        "href",
        `/${locale}/jogo/${exemplo.id}`,
      );
      await expect(page.getByRole("link", { name: messages.notFound.back })).toHaveAttribute("href", `/${locale}`);
    });
  });
}
