import { PageLoading } from "@/components/feedback/page-loading";

/** V4: shown while a game page (its manual) is on its way. */
export default function Loading() {
  return <PageLoading kind="game" />;
}
