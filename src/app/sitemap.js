import { SEED_NOVELS } from "@/lib/novels";
import { buildSitemapEntries } from "@/lib/seo.mjs";

export const dynamic = "force-static";

export default function sitemap() {
  return buildSitemapEntries(SEED_NOVELS);
}
