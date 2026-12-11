import { Suspense } from "react";
import HomeView from "@/components/HomeView";

export default function Home() {
  return (
    <Suspense fallback={<main className="min-h-screen" />}>
      <HomeView />
    </Suspense>
  );
}
