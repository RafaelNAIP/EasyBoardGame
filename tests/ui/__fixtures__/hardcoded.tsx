// Fixture for tests/ui/no-hardcoded-text.test.ts: each kind of hard-coded text appears once,
// next to things the detector must ignore (classes, URLs, whitespace, translated text).
const linkClass = "flex items-center gap-2 text-sm";

export function Sample({ source, t }: { source: string; t: (k: string) => string }) {
  const label = "Pergunte uma regra";
  const full = `Fonte: ${source}`;
  return (
    <div className={`${linkClass} md:flex-row`}>
      <p>Olá mundo</p>
      <button aria-label="Fechar" className="size-4">
        {t("ok")}{" "}
      </button>
      <a href="https://exemplo.org/Doc">{label}</a>
      <span title={full} />
    </div>
  );
}
