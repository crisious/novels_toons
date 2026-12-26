// 시험용 가짜 AI 서버 (OpenAI 호환 /v1/chat/completions). 시험 스크립트가 켜고 끈다.
import { createServer } from "node:http";

export function startMockAI(port = 0) {
  const calls = [];
  const srv = createServer((req, res) => {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    res.setHeader("access-control-allow-methods", "POST, OPTIONS");
    res.setHeader("access-control-allow-private-network", "true");
    if (req.method === "OPTIONS") return res.end();
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const msg = JSON.parse(body || "{}").messages?.at(-1)?.content || "";
      calls.push(msg.slice(0, 40));
      let out;
      if (msg.includes("기획하세요")) out = '```json\n{"title":"달빛 아래 첫 걸음","beats":["a","b","c"],"hook":"문이 열린다","notes":"존댓말"}\n```';
      else if (msg.includes("작품 소개를")) out = "시험용 작품 소개입니다. 두 번째 문장입니다.";
      else if (msg.includes("콘티를")) out = '```json\n{"title":"콘티 회차","panels":[{"scene":"{하나} stands","say":[["하나","안녕"]]}]}\n```';
      else if (msg.includes("웹툰 「")) out = '```json\n{"synopsis":"웹툰 소개","style":"anime","characters":{"하나":"girl"},"cover":"{하나}","outline":["1","2","3"]}\n```';
      else if (msg.includes("퇴고할")) out = "제목: 달빛 아래 첫 걸음\n\n퇴고된 첫 문단이에요.\n\n“안녕하세요.” 그녀가 말했다.\n\n문이 천천히 열렸다.";
      else if (msg.includes("위 기획대로")) out = "제목: 달빛 아래 첫 걸음\n\n초고 문단.";
      else out = "요약: 주인공이 문 앞에 섰다.";
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: out } }] }));
    });
  });
  return new Promise((resolvePromise, reject) => {
    srv.once("error", reject);
    srv.listen(port, "127.0.0.1", () => {
      const addr = srv.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolvePromise({
        port: actualPort,
        url: `http://127.0.0.1:${actualPort}`,
        calls,
        close: () => {
          srv.closeAllConnections?.();
          srv.close();
        },
      });
    });
  });
}
