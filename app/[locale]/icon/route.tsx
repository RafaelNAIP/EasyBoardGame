import { iconImage } from "@/components/brand/icon-image";

/** V4 · tab icon, 32×32 PNG. Under /<locale>/ because the language middleware redirects /icon. */
export function GET() {
  return iconImage(32);
}
