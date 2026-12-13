// Small DevTools protocol helper: import {connect} from './cdp.mjs'.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function connect(port) {
  const base = `http://127.0.0.1:${port}`;
  const list = async () => (await fetch(`${base}/json/list`)).json();

  async function session(target) {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
    let id = 0;
    const waiting = new Map();
    const listeners = new Map();
    // The next event of that name, e.g. once('Input.dragIntercepted').
    const once = (method) => new Promise((ok) => listeners.set(method, [...(listeners.get(method) ?? []), function f(p) {
      listeners.set(method, listeners.get(method).filter((g) => g !== f));
      ok(p);
    }]));
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.method) listeners.get(msg.method)?.forEach((f) => f(msg.params));
      if (waiting.has(msg.id)) {
        const { ok, bad } = waiting.get(msg.id);
        waiting.delete(msg.id);
        msg.error ? bad(new Error(msg.error.message)) : ok(msg.result);
      }
    };
    const send = (method, params = {}) => new Promise((ok, bad) => {
      waiting.set(++id, { ok, bad });
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => bad(new Error(`timeout: ${method}`)), 15000);
    });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate',
        { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      }
      return r.result.value;
    };
    // A trusted click on the element matching `selector`.
    const click = async (selector, { button = 'left', modifiers = 0 } = {}) => {
      const p = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, ...p, button, modifiers, clickCount: 1 });
      }
    };
    return { send, evaluate, click, once, close: () => ws.close(), id: target.id };
  }

  async function find(match, tries = 50) {
    for (let i = 0; i < tries; i++) {
      const t = (await list()).find(match);
      if (t) return t;
      await sleep(200);
    }
    throw new Error('target not found');
  }

  const pages = async () => (await list()).filter((t) => t.type === 'page');
  const open = async (match) => session(await find(match));
  return { list, pages, session, find, open };
}
