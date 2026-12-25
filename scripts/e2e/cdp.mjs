// 작은 Chrome 원격 조종 도구 (headless Chrome + DevTools 프로토콜). 시험 스크립트에서만 쓴다.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9333 + Math.floor(Math.random() * 500), width = 1280, height = 900 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "nt-e2e-"));
  const proc = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`,
    "--no-first-run", "--no-default-browser-check", `--window-size=${width},${height}`, "about:blank",
  ], { stdio: "ignore" });
  let tabs;
  for (let i = 0; i < 50; i++) {
    try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.some((t) => t.type === "page")) break; } catch {}
    await sleep(200);
  }
  const page = tabs.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const listeners = [];
  const logs = [];
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      const { resolve, reject } = waiting.get(msg.id);
      waiting.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method) {
      if (msg.method === "Runtime.exceptionThrown") logs.push("EXC " + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
      if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type))
        logs.push(msg.params.type + " " + msg.params.args.map((a) => a.value ?? a.description).join(" "));
      if (msg.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
      listeners.forEach((f) => f(msg));
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; waiting.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await send("Browser.setDownloadBehavior", { behavior: "allowAndName", downloadPath: join(dir, "dl"), eventsEnabled: true }).catch(() => {});

  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const goto = async (url) => {
    const loaded = new Promise((r) => { const f = (m) => m.method === "Page.loadEventFired" && (listeners.splice(listeners.indexOf(f), 1), r()); listeners.push(f); });
    await send("Page.navigate", { url });
    await loaded;
    await sleep(600);
  };
  const waitFor = async (expr, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { try { const v = await evaluate(expr); if (v) return v; } catch {} await sleep(150); }
    throw new Error("timeout: " + expr);
  };
  // 화면에 보이는 글자로 단추·링크를 찾아 누른다
  const click = async (text, sel = "button,a,label,[role=button],summary,option") => {
    const ok = await evaluate(`(() => { const t = ${JSON.stringify(text)}; const els = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.offsetParent !== null || e.tagName==='OPTION');
      const el = els.find(e => e.textContent.trim() === t) || els.find(e => e.textContent.includes(t)) || els.find(e => (e.getAttribute('aria-label')||e.title||'').includes(t));
      if (!el) return false; el.scrollIntoView({block:'center'}); el.click(); return true; })()`);
    if (!ok) throw new Error("click: no element " + text);
    await sleep(300);
  };
  // React 입력칸에 값 넣기
  const fill = async (selector, value) => {
    const ok = await evaluate(`(() => { const el = ${selector.startsWith("js:") ? selector.slice(3) : `document.querySelector(${JSON.stringify(selector)})`}; if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); if (el.tagName==='SELECT') el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`);
    if (!ok) throw new Error("fill: no element " + selector);
    await sleep(200);
  };
  const setFiles = async (selector, files) => {
    const { root } = await send("DOM.getDocument", { depth: -1, pierce: true });
    const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error("setFiles: no element " + selector);
    await send("DOM.setFileInputFiles", { nodeId, files });
    await sleep(500);
  };
  const text = () => evaluate("document.body.innerText");
  const screenshot = async (path) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    (await import("node:fs")).writeFileSync(path, Buffer.from(data, "base64"));
  };
  const close = async () => { try { ws.close(); } catch {} proc.kill(); await sleep(500); try { rmSync(dir, { recursive: true, force: true }); } catch {} };
  return { send, evaluate, goto, waitFor, click, fill, setFiles, text, screenshot, close, logs, dir, sleep };
}
