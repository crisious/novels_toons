// 정적 사이트 SEO 메타데이터, robots.txt, sitemap.xml 공용 헬퍼 (순수 ESM)

export const SITE_ORIGIN = "https://crisious.github.io";
export const SITE_BASE_PATH = "/novels_toons";
export const SITE_URL = `${SITE_ORIGIN}${SITE_BASE_PATH}`;
export const SITE_NAME = "Novels&Toons";
export const SITE_TITLE = "Novels&Toons - 직접 쓰고 연재하는 나만의 AI 소설·웹툰";
export const SITE_DESCRIPTION =
  "집필실에서 쓴 소설을 그대로 가져와 연재하는 나만의 AI 허용 웹소설·웹툰 사이트.";
export const DEFAULT_OG_IMAGE_PATH = "/covers/4acbb545-6d33-4c13-ba6a-f60917553fc6.jpg";

export const STATIC_ROUTES = [
  { path: "/", changeFrequency: "daily", priority: 1.0 },
  { path: "/library/", changeFrequency: "weekly", priority: 0.7 },
  { path: "/studio/", changeFrequency: "weekly", priority: 0.8 },
  { path: "/spell/", changeFrequency: "monthly", priority: 0.7 },
  { path: "/writer/", changeFrequency: "monthly", priority: 0.7 },
  { path: "/login/", changeFrequency: "monthly", priority: 0.5 },
  { path: "/policy/", changeFrequency: "monthly", priority: 0.5 },
];

export function toAbsoluteUrl(path = "/") {
  if (!path) return `${SITE_URL}/`;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function buildRobotsData() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
      },
    ],
    sitemap: toAbsoluteUrl("/sitemap.xml"),
  };
}

export function buildRobotsTxt() {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${toAbsoluteUrl("/sitemap.xml")}`,
    "",
  ].join("\n");
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSitemapEntries(novels = []) {
  const staticEntries = STATIC_ROUTES.map((route) => ({
    url: toAbsoluteUrl(route.path),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const seen = new Set(staticEntries.map((e) => e.url));
  const novelEntries = [];
  for (const item of novels) {
    const id = typeof item === "string" ? item : item?.id;
    if (!id) continue;
    const url = toAbsoluteUrl(`/novel/${encodeURIComponent(id)}/`);
    if (seen.has(url)) continue;
    seen.add(url);
    novelEntries.push({
      url,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }
  return [...staticEntries, ...novelEntries];
}

export function buildSitemapXml(novels = []) {
  const entries = buildSitemapEntries(novels);
  const body = entries
    .map(
      (entry) =>
        [
          "  <url>",
          `    <loc>${escapeXml(entry.url)}</loc>`,
          entry.changeFrequency ? `    <changefreq>${escapeXml(entry.changeFrequency)}</changefreq>` : null,
          entry.priority != null ? `    <priority>${Number(entry.priority).toFixed(1)}</priority>` : null,
          "  </url>",
        ]
          .filter(Boolean)
          .join("\n"),
    )
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    body,
    "</urlset>",
    "",
  ].join("\n");
}

export function buildSiteMetadata(basePath = "") {
  const defaultImage = toAbsoluteUrl(DEFAULT_OG_IMAGE_PATH);
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    icons: { icon: `${basePath || ""}/favicon.ico` },
    alternates: {
      canonical: toAbsoluteUrl("/"),
    },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "ko_KR",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      url: toAbsoluteUrl("/"),
      images: [
        {
          url: defaultImage,
          alt: SITE_NAME,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: [defaultImage],
    },
  };
}

export function buildNovelDescription(novel) {
  if (!novel) return SITE_DESCRIPTION;
  const flatSynopsis = String(novel.synopsis || "")
    .replace(/\s+/g, " ")
    .trim();
  const summary = flatSynopsis.length > 110 ? `${flatSynopsis.slice(0, 109).trimEnd()}…` : flatSynopsis;
  const metaParts = [];
  if (novel.author) metaParts.push(novel.author);
  const genres = Array.isArray(novel.genres) ? novel.genres.filter(Boolean).slice(0, 3) : [];
  if (genres.length > 0) metaParts.push(genres.join(", "));
  else if (novel.kind) metaParts.push(novel.kind);
  const suffix = metaParts.join(" · ");
  if (summary && suffix) return `${summary} — ${suffix}`;
  return summary || suffix || SITE_DESCRIPTION;
}

export function buildNovelMetadata(novel) {
  if (!novel) {
    return {
      title: SITE_NAME,
      description: SITE_DESCRIPTION,
    };
  }
  const title = `${novel.title} - ${SITE_NAME}`;
  const description = buildNovelDescription(novel);
  const canonical = toAbsoluteUrl(`/novel/${encodeURIComponent(novel.id)}/`);
  const imageUrl = toAbsoluteUrl(novel.cover || DEFAULT_OG_IMAGE_PATH);

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      locale: "ko_KR",
      title,
      description,
      url: canonical,
      images: [
        {
          url: imageUrl,
          alt: novel.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}
