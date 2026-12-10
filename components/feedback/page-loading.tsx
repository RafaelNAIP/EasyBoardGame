import { useTranslations } from "next-intl";
import { DiceMark } from "@/components/brand/dice-mark";

export interface PageLoadingProps {
  /** Which page is on its way: picks the line under the dice. */
  kind: "catalog" | "game";
}

/**
 * V4 · loading a page (app/[locale]/loading.tsx and the game's): the site's dice hopping in place
 * with a short line. Still for reduced motion (motion-reduce, on top of the global rule).
 */
export function PageLoading({ kind }: PageLoadingProps) {
  const t = useTranslations("loading");
  return (
    <div role="status" className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-24">
      <DiceMark size={56} strokeWidth={2.2} className="animate-bounce text-primary motion-reduce:animate-none" />
      <p className="font-bold">{t(kind)}</p>
    </div>
  );
}
