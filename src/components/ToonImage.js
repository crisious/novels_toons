"use client";
import { useEffect, useState } from "react";
import { BASE_PATH } from "@/lib/base";
import { resolveImage } from "@/lib/imagestore";

// 웹툰 컷 한 장: 사이트에 들어 있는 그림(/toons/...)과 작가가 올린 그림(idb:...)을 함께 다룬다
export default function ToonImage({ src, alt = "", className = "", eager = false }) {
  const [url, setUrl] = useState(src?.startsWith("idb:") ? null : `${BASE_PATH}${src}`);
  useEffect(() => {
    let live = true;
    if (src?.startsWith("idb:")) resolveImage(src).then((u) => live && setUrl(u));
    else setUrl(`${BASE_PATH}${src}`);
    return () => {
      live = false;
    };
  }, [src]);
  if (!url) return <div className={`aspect-[3/4] w-full animate-pulse bg-muted ${className}`} aria-label={alt} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className={`block w-full select-none ${className}`} />;
}
