import Link from "next/link";
import { HeartIcon, MailIcon, SparklesIcon } from "@/components/Icons";

export const metadata = { title: "운영 정책 - Novels&Toons" };

export default function PolicyPage() {
  return (
    <main className="min-h-screen bg-background text-foreground py-20 px-4 flex justify-center">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-12">
          <div className="inline-flex p-3 text-primary mb-6">
            <SparklesIcon size={32} />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold font-serif mb-4">Novels&amp;Toons 운영 정책</h1>
          <p className="text-lg text-muted-foreground">직접 쓰고, AI와 함께 다듬고, 여기서 바로 연재해요 ✨</p>
        </div>
        <div className="p-8 rounded-2xl bg-card border border-border shadow-sm space-y-8">
          <section className="space-y-3">
            <h2 className="text-xl font-bold flex items-center gap-2">🤖 AI 협업 작품에 대하여</h2>
            <p className="leading-relaxed text-muted-foreground">
              Novels&amp;Toons는 집필실에서 쓴 이야기를 연재하는 개인 서재예요.
              <br />
              작가의 상상력과 AI 도구가 함께 만든 글도 반갑게 받아요.
            </p>
            <p className="leading-relaxed text-muted-foreground">
              <b className="text-foreground">AI의 도움을 받은 작품은 ‘AI 협업’ 표시를 달아 연재합니다.</b>
              <br />
              줄거리를 정리하거나 막힌 장면을 풀고 문장을 다듬는 데 AI를 써도 돼요. 🚀
              <br />
              다만 이야기의 방향과 마지막 선택은 언제나 작가가 정해요.
            </p>
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-bold flex items-center gap-2">🍪 데이터와 프라이버시</h2>
            <p className="leading-relaxed text-muted-foreground">
              읽던 회차, 즐겨찾기, 작가 계정과 연재 작품은 모두 이 브라우저에만 저장돼요.
              <br />
              서버나 다른 어떤 곳으로도 절대 보내지 않으니, 걱정 없이 아주 편안하게 즐겨 주시면 된답니다!
            </p>
          </section>
          <hr className="border-border" />
          <section className="space-y-4 text-center">
            <h2 className="text-xl font-bold flex justify-center items-center gap-2">
              <HeartIcon size={20} className="text-red-500 fill-current" /> 문의하기
            </h2>
            <p className="text-muted-foreground mb-4">궁금한 점이 있거나 새 작품을 올리고 싶으시다면 언제든 작가 스튜디오를 열어 보세요.</p>
            <Link
              href="/studio/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-transparent text-foreground rounded-full font-bold hover:opacity-80 transition"
            >
              <MailIcon size={18} /> 작가 스튜디오 열기
            </Link>
          </section>
        </div>
      </div>
    </main>
  );
}
