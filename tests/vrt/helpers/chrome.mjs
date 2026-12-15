import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_PATHS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];

export function findChrome() {
  for (const p of CHROME_PATHS) {
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch {
      // 继续找下一个
    }
  }
  return null;
}

function waitForEndpoint(process, timeoutMs) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('等待 DevTools 端点超时')), timeoutMs);
    const onData = (chunk) => {
      output += String(chunk);
      const match = output.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        cleanup();
        resolve(match[1]);
      }
    };
    const cleanup = () => {
      process.stderr.off('data', onData);
    };
    process.stderr.on('data', onData);
    process.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Chrome 意外退出'));
    });
  });
}

/**
 * 零依赖 CDP 客户端（Node 22 内置 WebSocket）。
 */
export function createCdpClient(endpoint) {
  const socket = new WebSocket(endpoint);
  let nextId = 1;
  const pending = new Map();
  const eventWaiters = [];
  const listeners = new Map();

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve(undefined), { once: true });
    socket.addEventListener('error', (event) => reject(event), { once: true });
  });

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id !== undefined && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method) {
      for (const waiter of eventWaiters.splice(0)) {
        if (waiter.method === message.method) waiter.resolve(message.params);
        else eventWaiters.push(waiter);
      }
      const cbs = listeners.get(message.method);
      if (cbs) {
        for (const cb of cbs) cb(message.params);
      }
    }
  });

  return {
    ready,
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    onEvent(method, cb) {
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method).add(cb);
      return () => listeners.get(method)?.delete(cb);
    },
    waitForEvent(method, timeoutMs = 30000) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`等待事件超时: ${method}`)), timeoutMs);
        eventWaiters.push({
          method,
          resolve: (params) => {
            clearTimeout(timer);
            resolve(params);
          },
        });
      });
    },
    close() {
      socket.close();
    },
  };
}

export async function launchChrome() {
  const executable = findChrome();
  if (!executable) throw new Error('未找到系统 Chrome/Edge');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vrt-chrome-'));
  const proc = spawn(
    executable,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--window-size=1280,720',
      `--user-data-dir=${userDataDir}`,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const endpoint = await waitForEndpoint(proc, 30000);
  const targets = await (await fetch('http://127.0.0.1:' + new URL(endpoint.replace(/^ws:\/\//, 'http://')).port + '/json/list')).json();
  const pageTarget = targets.find((t) => t.type === 'page');
  if (!pageTarget) throw new Error('无可用的 page target');
  const client = createCdpClient(pageTarget.webSocketDebuggerUrl);
  await client.ready;
  return {
    client,
    async close() {
      client.close();
      proc.kill();
      for (let attempt = 0; attempt < 10; attempt++) {
        try {
          fs.rmSync(userDataDir, { recursive: true, force: true });
          return;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
    },
  };
}

export async function screenshotElement(client, url, selector, maskSelectors = []) {
  await client.send('Page.enable');
  const loadFired = client.waitForEvent('Page.loadEventFired');
  await client.send('Page.navigate', { url });
  await loadFired;
  await client.send('Runtime.evaluate', {
    expression: `new Promise((resolve) => { if (document.fonts && document.fonts.ready) { document.fonts.ready.then(() => resolve(1)); } else { resolve(0); } })`,
    awaitPromise: true,
  });
  if (maskSelectors.length > 0) {
    await client.send('Runtime.evaluate', {
      expression: `document.querySelectorAll(${JSON.stringify(maskSelectors.join(','))}).forEach((el) => { el.style.visibility = 'hidden'; });`,
    });
  }
  const { result } = await client.send('Runtime.evaluate', {
    expression: `(function () { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`,
    returnByValue: true,
  });
  if (!result.value) throw new Error(`未找到元素: ${selector}`);
  const { x, y, width, height } = result.value;
  const shot = await client.send('Page.captureScreenshot', {
    format: 'png',
    clip: { x, y, width, height, scale: 1 },
  });
  return Buffer.from(shot.data, 'base64');
}

export async function captureScenario(client, url, options = {}) {
  const {
    viewport = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
    reducedMotion = 'reduce',
    theme = 'light',
    selector = null,
    maskSelectors = [],
    beforeCapture = null,
  } = options;

  await client.send('Page.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.deviceScaleFactor ?? 1,
    mobile: Boolean(viewport.mobile),
  });
  await client.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-reduced-motion', value: reducedMotion },
      { name: 'prefers-color-scheme', value: theme === 'dark' ? 'dark' : 'light' },
    ],
  });

  const { identifier } = await client.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('theme', ${JSON.stringify(theme)}); } catch (e) {}`,
  });

  try {
    const loadFired = client.waitForEvent('Page.loadEventFired');
    await client.send('Page.navigate', { url });
    await loadFired;
    await client.send('Runtime.evaluate', {
      expression: `new Promise((resolve) => {
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve(1))));
        } else {
          requestAnimationFrame(() => resolve(0));
        }
      })`,
      awaitPromise: true,
    });

    if (beforeCapture) {
      await client.send('Runtime.evaluate', {
        expression: `(${beforeCapture.toString()})()`,
        awaitPromise: true,
      });
      await client.send('Runtime.evaluate', {
        expression: `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(1))))`,
        awaitPromise: true,
      });
    }

    if (maskSelectors.length > 0) {
      await client.send('Runtime.evaluate', {
        expression: `document.querySelectorAll(${JSON.stringify(maskSelectors.join(','))}).forEach((el) => { el.style.visibility = 'hidden'; });`,
      });
    }

    if (selector) {
      const { result } = await client.send('Runtime.evaluate', {
        expression: `(function () { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`,
        returnByValue: true,
      });
      if (!result.value) throw new Error(`未找到元素: ${selector}`);
      const { x, y, width, height } = result.value;
      const shot = await client.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x, y, width, height, scale: 1 },
      });
      return Buffer.from(shot.data, 'base64');
    }

    const shot = await client.send('Page.captureScreenshot', { format: 'png' });
    return Buffer.from(shot.data, 'base64');
  } finally {
    await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
  }
}
