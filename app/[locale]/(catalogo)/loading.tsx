import { PageLoading } from "@/components/feedback/page-loading";

/**
 * V4: shown while the catalog page is on its way. In the (catalogo) route group so this loading
 * boundary wraps only the catalog: at app/[locale]/ it would wrap every page and turn their
 * notFound() into a 200 (the response would already be streaming).
 */
export default function Loading() {
  return <PageLoading kind="catalog" />;
}
