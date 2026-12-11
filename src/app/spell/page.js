import Link from "next/link";
import { SpellChecker } from "@/components/SpellPanel";

export const metadata = { title: "맞춤법 검사기 - Novels&Toons" };

export default function SpellPage() {
  return (
    <main className="min-h-screen bg-background text-foreground py-16 px-4 flex justify-center">
      <div className="w-full max-w-3xl">
        <div className="text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold font-serif mb-3">맞춤법 검사기</h1>
          <p className="text-muted-foreground">
            원고를 붙여 넣으면 자주 틀리는 표기와 띄어쓰기를 찾아 고쳐 드려요. 글은 이 브라우저 밖으로 나가지 않아요.
          </p>
        </div>
        <div className="p-6 md:p-8 rounded-2xl bg-card border border-border shadow-sm">
          <SpellChecker />
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          연재 중인 작품 전체를 한 번에 고치려면{" "}
          <Link href="/studio/" className="text-primary font-medium underline underline-offset-4">
            작가 스튜디오
          </Link>
          에서 작품 옆 ‘맞춤법’ 버튼을 눌러 주세요.
        </p>
      </div>
    </main>
  );
}
