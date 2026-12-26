import Link from "next/link";
import { HeartIcon, MailIcon, SparklesIcon } from "@/components/Icons";
import ConsentControls from "@/components/ConsentControls";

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
            <h2 className="text-xl font-bold flex items-center gap-2">🤖 AI 창작물에 대하여</h2>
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
          <section className="space-y-4">
            <h2 className="text-xl font-bold flex items-center gap-2">🍪 데이터와 프라이버시</h2>
            <p className="leading-relaxed text-muted-foreground">
              열람, 집필, 로컬 계정, 연재 원고와 웹툰 컷은 별도 서버 없이 이 브라우저의{" "}
              <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-xs">localStorage</code>와{" "}
              <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-xs">IndexedDB</code>에만 보관돼요.
              맞춤법 교정도 브라우저 안에서 규칙 기반으로만 동작합니다.
            </p>
            <p className="leading-relaxed text-muted-foreground">
              <b className="text-foreground">외부 전송 예외 (AI 집필 에이전트):</b> 사용자가 작가 스튜디오의 AI 집필 에이전트에
              직접 API 키 또는 서버 주소를 입력하고 실행 버튼을 눌렀을 때에 한해, 입력한 줄거리·회차 문맥이 브라우저에서
              사용자가 선택한 외부 LLM API(Anthropic, Google Gemini, OpenAI 또는 사용자 지정 서버)로 직접 전송됩니다. API 키 역시 이 브라우저에만
              저장되며 Novels&amp;Toons가 별도로 수집하지 않습니다.
            </p>
            <p className="leading-relaxed text-muted-foreground">
              <b className="text-foreground">외부 전송 예외 (위키백과 소재 조사):</b> 사용자가 스튜디오에서 위키백과 소재 조사
              검색 버튼을 직접 실행할 때만 입력한 검색어가 인증 정보 없이 한국어 위키백과 공개 API(
              <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-xs">ko.wikipedia.org</code>)로 전송됩니다.
            </p>
            <ConsentControls />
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
