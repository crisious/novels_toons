"use client";
import Link from "next/link";
import { useUser } from "@/lib/store";
import { signOut } from "@/lib/account";

// 꼬리말의 계정 링크: 로그인 전엔 로그인·계정 만들기, 로그인 뒤엔 로그아웃
export default function FooterAccount() {
  const [user] = useUser();
  if (user)
    return (
      <li>
        <button type="button" onClick={signOut} className="hover:text-foreground">
          로그아웃 ({user.name})
        </button>
      </li>
    );
  return (
    <>
      <li>
        <Link href="/login/">로그인</Link>
      </li>
      <li>
        <Link href="/login/?mode=signup">계정 만들기</Link>
      </li>
    </>
  );
}
