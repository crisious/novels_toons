import Link from "next/link";
import FooterAccount from "./FooterAccount";

export default function Footer() {
  return (
    <footer className="border-t border-border bg-background cookie-banner-safe-bottom">
      <div className="mx-auto max-w-[934px] px-4 pt-8 pb-12 text-xs text-muted-foreground md:px-0">
        <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-foreground/80">
          <li><Link href="/policy/" className="font-bold text-foreground">이용약관 · 운영 정책</Link></li>
          <li><Link href="/spell/">맞춤법 검사기</Link></li>
          <li><Link href="/studio/">작가 스튜디오</Link></li>
          <FooterAccount />
        </ul>
        <p className="leading-5">
          Novels&amp;Toons는 집필실에서 쓴 웹소설·웹툰을 연재하는 개인 서재입니다. AI의 도움을 받은 작품도 함께 연재해요.
          <br />
          작가 계정과 연재 작품은 이 브라우저에만 저장됩니다.
        </p>
        <p className="mt-4">© Novels&amp;Toons</p>
      </div>
    </footer>
  );
}
