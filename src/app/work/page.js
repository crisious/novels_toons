"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import NovelView from "@/components/NovelView";
import { usePublished } from "@/lib/store";
import { seedById } from "@/lib/novels";

// 집필실에서 가져와 연재한 작품 페이지 (/work/?id=...)
export default function WorkPage() {
  const [id, setId] = useState(null);
  const [published, , ready] = usePublished();
  useEffect(() => {
    setId(new URLSearchParams(window.location.search).get("id"));
  }, []);
  if (!ready || id === null) return <main className="min-h-screen" />;
  const novel = published.find((n) => n.id === id) || seedById(id);
  if (!novel) {
    return (
      <main className="min-h-[70vh] flex flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="text-xl font-bold">작품을 찾을 수 없어요</h1>
        <p className="text-muted-foreground text-sm">연재가 내려갔거나, 다른 브라우저에서 올린 작품일 수 있어요.</p>
        <Link href="/" className="px-6 py-2 rounded-full bg-primary text-primary-foreground font-bold">
          첫 화면으로
        </Link>
      </main>
    );
  }
  return <NovelView novel={novel} />;
}
