// 시험용 정적 파일 서버 (out 폴더). 시험이 끝나면 닫힌다.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname } from "node:path";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain", ".ico": "image/x-icon", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
export function serve(root, port = 18780) {
  const srv = createServer((req, res) => {
    let p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
    if (!existsSync(p)) { res.statusCode = 404; return res.end("404"); }
    res.setHeader("content-type", TYPES[extname(p)] || "application/octet-stream");
    res.end(readFileSync(p));
  });
  return new Promise((r) => srv.listen(port, "127.0.0.1", () => r({ url: `http://127.0.0.1:${port}`, close: () => srv.close() })));
}
