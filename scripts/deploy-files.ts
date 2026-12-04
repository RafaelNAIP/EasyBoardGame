/**
 * What `vercel deploy` uploads (F11). The CLI deploy is driven by an allowlist in .vercelignore:
 * `/*` drops everything, then `!/path` lines bring back only what the site needs.
 * Only anchored patterns (starting with "/") are supported, with .gitignore semantics:
 * the last matching rule wins, and a path inside an excluded folder can't be brought back.
 */

export interface IgnoreRule {
  negate: boolean;
  pattern: RegExp;
}

/** Turns an anchored glob into a regex over a whole path; `*` never crosses a folder. */
function globToRegExp(glob: string): RegExp {
  const body = glob
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^/]*");
  return new RegExp(`^${body}$`);
}

export function parseVercelignore(text: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const negate = line.startsWith("!");
    const glob = negate ? line.slice(1) : line;
    if (!glob.startsWith("/")) {
      throw new Error(`padrão não ancorado no .vercelignore: "${line}" (comece com "/")`);
    }
    rules.push({ negate, pattern: globToRegExp(glob.slice(1).replace(/\/$/, "")) });
  }
  return rules;
}

/** True when the file (path relative to the project, with "/") goes up in the deploy. */
export function isUploaded(path: string, rules: IgnoreRule[]): boolean {
  const parts = path.split("/");
  // Each prefix (folder, then subfolder, then the file) must survive on its own.
  for (let i = 1; i <= parts.length; i++) {
    const prefix = parts.slice(0, i).join("/");
    let ignored = false;
    for (const rule of rules) {
      if (rule.pattern.test(prefix)) ignored = !rule.negate;
    }
    if (ignored) return false;
  }
  return true;
}

export interface UploadProblem {
  path: string;
  reason: string;
}

const FORBIDDEN: { test: (path: string) => boolean; reason: string }[] = [
  {
    test: (p) => {
      const name = p.split("/").at(-1)!;
      return name.startsWith(".env") && name !== ".env.example";
    },
    reason: "arquivo de variáveis de ambiente (pode ter chave)",
  },
  { test: (p) => p.startsWith("evals/results/"), reason: "resultado de eval (fica só local)" },
  { test: (p) => p.startsWith(".vercel/"), reason: "configuração local da Vercel" },
  { test: (p) => p.split("/").includes("node_modules"), reason: "dependência instalada (a Vercel instala)" },
  { test: (p) => p.endsWith(".pem") || p.endsWith(".key"), reason: "chave ou certificado" },
];

/** Files that must never go up, whatever the allowlist says. */
export function checkUploads(paths: string[]): UploadProblem[] {
  const problems: UploadProblem[] = [];
  for (const path of paths) {
    const hit = FORBIDDEN.find((f) => f.test(path));
    if (hit) problems.push({ path, reason: hit.reason });
  }
  return problems;
}
