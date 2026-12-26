// 작은 Chrome 원격 조종 도구 (headless Chrome + DevTools 프로토콜). 시험 스크립트에서만 쓴다.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findInPath(names) {
  const dirs = (process.env.PATH || "").split(delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const full = join(dir, name);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

export function findChrome() {
  const fromEnv = process.env.CHROME_PATH || process.env.CHROME;
  if (fromEnv) {
    if (existsSync(fromEnv)) return fromEnv;
    throw new Error(`CHROME_PATH에 지정된 실행 파일을 찾을 수 없습니다: ${fromEnv}`);
  }

  const candidates = [];
  if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    );
  } else if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || "";
    candidates.push(
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      ...(localAppData ? [join(localAppData, "Google\\Chrome\\Application\\chrome.exe")] : []),
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium",
    );
  }

  for (const p of candidates) {
    if (existsSync(p)) return p;
  }

  const pathNames =
    process.platform === "win32"
      ? ["chrome.exe", "msedge.exe"]
      : ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
  const found = findInPath(pathNames);
  if (found) return found;

  throw new Error(
    "Chrome/Chromium 실행 파일을 찾을 수 없습니다. CHROME_PATH 환경 변수에 브라우저 경로를 지정해 주세요.",
  );
}

export async function launch({ port = 9333 + Math.floor(Math.random() * 500), width = 1280, height = 900 } = {}) {
  const chrome = findChrome();
  const dir = mkdtempSync(join(tmpdir(), "nt-e2e-"));
  const dlDir = join(dir, "dl");
  mkdirSync(dlDir, { recursive: true });

  const args = [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${dir}`,
    "--no-first-run",
    "--no-default-browser-check",
    `--window-size=${width},${height}`,
    ...(process.platform === "linux" ? ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] : []),
    "about:blank",
  ];
  const proc = spawn(chrome, args, { stdio: "ignore" });

  let ws = null;
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    try {
      ws?.close();
    } catch {}
    if (proc.exitCode === null && !proc.killed) {
      try {
        proc.kill("SIGTERM");
      } catch {}
      await new Promise((resolve) => {
        const t = setTimeout(() => {
          if (proc.exitCode === null) {
            try {
              proc.kill("SIGKILL");
            } catch {}
          }
          resolve();
        }, 1500);
        proc.once("exit", () => {
          clearTimeout(t);
          resolve();
        });
      });
    }
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {}
  };

  try {
    let tabs = null;
    for (let i = 0; i < 150; i++) {
      if (proc.exitCode !== null) {
        throw new Error(`Chrome이 조기 종료되었습니다 (code=${proc.exitCode})`);
      }
      try {
        tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        if (Array.isArray(tabs) && tabs.some((t) => t.type === "page")) break;
      } catch {}
      await sleep(200);
    }
    const page = Array.isArray(tabs) ? tabs.find((t) => t.type === "page") : null;
    if (!page?.webSocketDebuggerUrl) {
      throw new Error(`Chrome DevTools 탭에 연결하지 못했습니다 (port=${port})`);
    }

    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("CDP WebSocket 연결 실패")), { once: true });
    });

    let id = 0;
    const waiting = new Map();
    const listeners = [];
    const logs = [];
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const i = ++id;
        waiting.set(i, { resolve, reject });
        ws.send(JSON.stringify({ id: i, method, params }));
      });

    ws.addEventListener("message", (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && waiting.has(msg.id)) {
        const { resolve, reject } = waiting.get(msg.id);
        waiting.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        if (msg.method === "Runtime.exceptionThrown") {
          logs.push("EXC " + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
        }
        if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) {
          logs.push(msg.params.type + " " + msg.params.args.map((a) => a.value ?? a.description).join(" "));
        }
        if (msg.method === "Page.javascriptDialogOpening") {
          send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
        }
        listeners.forEach((f) => f(msg));
      }
    });

    await send("Page.enable");
    await send("Runtime.enable");
    await send("DOM.enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await send("Browser.setDownloadBehavior", {
      behavior: "allowAndName",
      downloadPath: dlDir,
      eventsEnabled: true,
    }).catch(() => {});

    const evaluate = async (expr) => {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        throw new Error("eval: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      }
      return r.result.value;
    };
    const goto = async (url) => {
      const loaded = new Promise((resolve) => {
        const f = (m) => {
          if (m.method === "Page.loadEventFired") {
            listeners.splice(listeners.indexOf(f), 1);
            resolve();
          }
        };
        listeners.push(f);
      });
      await send("Page.navigate", { url });
      await loaded;
      await sleep(600);
    };
    const waitFor = async (expr, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        try {
          const v = await evaluate(expr);
          if (v) return v;
        } catch {}
        await sleep(150);
      }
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
    const screenshot = async (filePath) => {
      const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      mkdirSync(dirname(filePath), { recursive: true });
      writeFileSync(filePath, Buffer.from(data, "base64"));
    };

    return { send, evaluate, goto, waitFor, click, fill, setFiles, text, screenshot, close, logs, dir, sleep };
  } catch (err) {
    await close();
    throw err;
  }
}
