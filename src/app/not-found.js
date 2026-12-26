import Link from "next/link";

export const metadata = { title: "페이지를 찾을 수 없어요 - Novels&Toons" };

// 내려간 작품의 옛 주소로 들어온 독자도 여기로 온다
export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-bold">페이지를 찾을 수 없어요</h1>
      <p className="text-sm text-muted-foreground break-keep">주소가 바뀌었거나 연재가 끝나 내려간 작품일 수 있어요.</p>
      <Link href="/" className="rounded-full bg-primary px-6 py-2 font-bold text-primary-foreground">
        첫 화면으로
      </Link>
    </main>
  );
}
