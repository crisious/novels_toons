import { notFound } from "next/navigation";
import NovelView from "@/components/NovelView";
import { SEED_NOVELS, seedById } from "@/lib/novels";
import { buildNovelMetadata } from "@/lib/seo.mjs";

export const dynamicParams = false;

export function generateStaticParams() {
  return SEED_NOVELS.map((n) => ({ id: n.id }));
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const n = seedById(id);
  return buildNovelMetadata(n);
}

export default async function NovelPage({ params }) {
  const { id } = await params;
  const novel = seedById(id);
  if (!novel) notFound();
  return <NovelView novel={novel} />;
}
