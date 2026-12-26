import { buildRobotsData } from "@/lib/seo.mjs";

export const dynamic = "force-static";

export default function robots() {
  return buildRobotsData();
}
