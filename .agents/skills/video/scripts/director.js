(() => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const mark = (type, data) => (window.__tl ||= []).push({ t: Date.now(), type, ...data });
  const root = () => {
    let el = document.querySelector("#__dir");
    if (!el) {
      el = document.createElement("div");
      el.id = "__dir";
      el.innerHTML = `
        <style>
          #__dir{position:fixed;inset:0;pointer-events:none;z-index:2147483646;font-family:Inter,system-ui,sans-serif}
          #__dir .dim{position:fixed;background:rgba(0,0,0,.62);transition:all .6s cubic-bezier(.2,.8,.2,1);opacity:0}
          #__dir .ring{position:fixed;border:2px solid #ffb02e;border-radius:10px;box-shadow:0 0 0 4px rgba(255,176,46,.25),0 0 28px rgba(255,176,46,.45);transition:all .6s cubic-bezier(.2,.8,.2,1);opacity:0}
          #__dir.on .dim,#__dir.on .ring{opacity:1}
          #__dir .cap{position:fixed;left:50%;bottom:48px;transform:translateX(-50%) scale(.85);width:1240px;max-width:92vw;color:#fff;font-family:"Arial Black","Helvetica Neue",Inter,system-ui,sans-serif;font-size:50px;line-height:1.12;font-weight:900;letter-spacing:-.01em;text-transform:uppercase;text-align:center;-webkit-text-stroke:2px #000;paint-order:stroke fill;text-shadow:0 4px 0 #000,0 0 24px rgba(0,0,0,.9),0 0 48px rgba(0,0,0,.7);opacity:0;transition:opacity .18s ease,transform .22s cubic-bezier(.2,1.6,.4,1)}
          #__dir .cap.show{opacity:1;transform:translateX(-50%) scale(1)}
          #__dir .cap b{color:#ffd400}
          #__dir .cap .w{color:#8a8a8a;transition:color .22s ease}
          #__dir .cap b .w{color:#8c7400}
          #__dir .cap.show .w{color:#fff}
          #__dir .cap.show b .w{color:#ffd400}
          #__dir .cap:not(.show) .w{transition:none}
          #__dir .bar{display:none}
          #__dir .cur{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;transform:translate(50vw,50vh);transition:transform .6s cubic-bezier(.2,.8,.2,1),opacity .2s;will-change:transform;opacity:0}
          #__dir .cur i{display:block;width:100%;height:100%;border-radius:50%;background:rgba(255,176,46,.95);box-shadow:0 0 0 6px rgba(255,176,46,.3);transition:transform .15s}
          #__dir .cur.show{opacity:1}
          #__dir .cur.press i{transform:scale(.6)}
          #__dir .title{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0b0b0c;color:#fff;opacity:0;transition:opacity .6s}
          #__dir .title.show{opacity:1}
          #__dir .title h1{font-family:"Arial Black","Helvetica Neue",Inter,system-ui,sans-serif;font-size:76px;margin:0 0 18px;font-weight:900;letter-spacing:-.02em;text-transform:uppercase;text-align:center;line-height:1.02}
          #__dir .title p{font-size:30px;color:#ffd400;margin:0;font-weight:800;text-transform:uppercase;text-align:center}
        </style>
        <div class="dim" data-d="t"></div><div class="dim" data-d="b"></div><div class="dim" data-d="l"></div><div class="dim" data-d="r"></div>
        <div class="ring"></div>
        <div class="cap"><span class="txt"></span><div class="bar"></div></div>
        <div class="cur"><i></i></div>
        <div class="title"><h1></h1><p></p></div>`;
      document.body.append(el);
    }
    return el;
  };

  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    let x = r.left;
    let y = r.top;
    let w = r.width;
    let h = r.height;
    let win = el.ownerDocument.defaultView;
    while (win && win !== window && win.frameElement) {
      const fe = win.frameElement;
      const fr = fe.getBoundingClientRect();
      const k = fe.offsetWidth ? fr.width / fe.offsetWidth : 1;
      x = fr.left + x * k;
      y = fr.top + y * k;
      w *= k;
      h *= k;
      win = win.parent;
    }
    return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
  };

  const box = (target) => {
    const els = (Array.isArray(target) ? target : [target]).filter(Boolean);
    const rs = els.map(rectOf);
    const pad = 8;
    return {
      x: Math.max(4, Math.min(...rs.map((r) => r.left)) - pad),
      y: Math.max(4, Math.min(...rs.map((r) => r.top)) - pad),
      x2: Math.min(innerWidth - 4, Math.max(...rs.map((r) => r.right)) + pad),
      y2: Math.min(innerHeight - 4, Math.max(...rs.map((r) => r.bottom)) + pad),
    };
  };

  const frame = (target) => {
    const el = root();
    const b = box(target);
    const W = innerWidth;
    const H = innerHeight;
    const set = (n, s) => Object.assign(el.querySelector(n).style, s);
    set('[data-d="t"]', {
      left: "0px",
      top: "0px",
      width: W + "px",
      height: Math.max(0, b.y) + "px",
    });
    set('[data-d="b"]', {
      left: "0px",
      top: b.y2 + "px",
      width: W + "px",
      height: Math.max(0, H - b.y2) + "px",
    });
    set('[data-d="l"]', {
      left: "0px",
      top: b.y + "px",
      width: Math.max(0, b.x) + "px",
      height: b.y2 - b.y + "px",
    });
    set('[data-d="r"]', {
      left: b.x2 + "px",
      top: b.y + "px",
      width: Math.max(0, W - b.x2) + "px",
      height: b.y2 - b.y + "px",
    });
    set(".ring", {
      left: b.x + "px",
      top: b.y + "px",
      width: b.x2 - b.x + "px",
      height: b.y2 - b.y + "px",
    });
    el.classList.add("on");
    mark("frame", { box: b });
  };

  const unframe = () => {
    root().classList.remove("on");
    mark("unframe");
  };

  const WORD_MS = 330;
  const LEAD_MS = 250;
  const HOLD_MS = 1300;

  const karaoke = (container, html) => {
    container.innerHTML = html;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let count = 0;
    for (const node of nodes) {
      const frag = document.createDocumentFragment();
      for (const part of node.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.append(part);
          continue;
        }
        const word = document.createElement("span");
        word.className = "w";
        word.textContent = part;
        word.style.transitionDelay = LEAD_MS + count * WORD_MS + "ms";
        count++;
        frag.append(word);
      }
      node.replaceWith(frag);
    }
    return count;
  };

  const readingTime = (words) => Math.max(2600, LEAD_MS + words * WORD_MS + HOLD_MS);

  const caption = async (html, ms) => {
    const cap = root().querySelector(".cap");
    cap.classList.remove("show");
    void cap.offsetWidth;
    const words = karaoke(cap.querySelector(".txt"), html);
    void cap.offsetWidth;
    if (html) cap.classList.add("show");
    mark(html ? "caption" : "hide", html ? { html } : {});
    await sleep(ms ?? readingTime(words));
  };

  const hideCaption = () => {
    root().querySelector(".cap").classList.remove("show");
    mark("hide");
  };

  const scrollTo = async (target, at = 0.42) => {
    const els = (Array.isArray(target) ? target : [target]).filter(Boolean);
    const doc = els[0].ownerDocument;
    if (doc !== document) {
      const inner = els
        .filter((e) => e.ownerDocument === doc)
        .map((e) => e.getBoundingClientRect());
      const top = Math.min(...inner.map((r) => r.top));
      const bottom = Math.max(...inner.map((r) => r.bottom));
      const mid = (top + bottom) / 2;
      const want = doc.defaultView.innerHeight * at;
      const sc = doc.scrollingElement;
      const goal = Math.max(
        0,
        Math.min(sc.scrollHeight - doc.defaultView.innerHeight, sc.scrollTop + mid - want)
      );
      if (Math.abs(goal - sc.scrollTop) < 4) return;
      sc.scrollTo({ top: goal, behavior: "smooth" });
      for (let i = 0; i < 40; i++) {
        await sleep(40);
        if (Math.abs(sc.scrollTop - goal) < 2) break;
      }
      await sleep(150);
      return;
    }
    const rects = els.map(rectOf);
    const mid = (Math.min(...rects.map((r) => r.top)) + Math.max(...rects.map((r) => r.bottom))) / 2;
    const want = innerHeight * at;
    let scroller = els[0].parentElement;
    while (
      scroller &&
      scroller !== document.body &&
      !(
        scroller.scrollHeight - scroller.clientHeight > 40 &&
        /(auto|scroll)/.test(getComputedStyle(scroller).overflowY)
      )
    )
      scroller = scroller.parentElement;
    if (!scroller || scroller === document.body) scroller = document.scrollingElement;
    const distance = mid - want;
    scroller.scrollTo({
      top: scroller.scrollTop + distance,
      behavior: Math.abs(distance) > innerHeight * 1.2 ? "instant" : "smooth",
    });
    let last = -1;
    for (let i = 0; i < 75 && scroller.scrollTop !== last; i++) {
      last = scroller.scrollTop;
      await sleep(60);
    }
    await sleep(120);
  };

  const spot = async (target, html, ms, noScroll) => {
    const els = (Array.isArray(target) ? target : [target]).filter(Boolean);
    if (!els.length) throw new Error("spot: nothing to highlight for " + html);
    if (!noScroll) await scrollTo(els);
    frame(els);
    await sleep(350);
    await caption(html, ms);
  };

  const cursorAt = { x: innerWidth / 2, y: innerHeight / 2 };
  const moveCursorTo = async (x, y, real = true) => {
    const cur = root().querySelector(".cur");
    cur.classList.add("show");
    cur.style.transform = `translate(${x}px, ${y}px)`;
    cursorAt.x = x;
    cursorAt.y = y;
    if (real && window.__pw) window.__pw("move", x, y);
    await sleep(650);
  };
  const centerOf = (target) => {
    const r = rectOf(target);
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const moveCursor = async (target) => moveCursorTo(...centerOf(target));
  const tapAt = async (x, y) => {
    await moveCursorTo(x, y);
    const cur = root().querySelector(".cur");
    cur.classList.add("press");
    await sleep(140);
    await window.__pw("click", x, y);
    cur.classList.remove("press");
    await sleep(200);
  };

  const click = async (target, scroll = true) => {
    if (scroll) await scrollTo(target);
    await tapAt(...centerOf(target));
  };

  const hideCursor = () => root().querySelector(".cur").classList.remove("show");

  const type = async (input, text) => {
    await moveCursor(input);
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set;
    let value = input.value;
    for (const ch of text) {
      value += ch;
      setter.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await sleep(45);
    }
  };

  const waitFor = async (fn, ms = 20000) => {
    const start = Date.now();
    while (Date.now() - start < ms) {
      const v = fn();
      if (v) return v;
      await sleep(100);
    }
    throw new Error("waitFor timed out: " + fn);
  };

  const navigate = (url) => {
    if (window.__navigate) return window.__navigate(url);
    if (window.next?.router) return window.next.router.push(url);
    throw new Error("go: no client-side router; define window.__navigate in the steps file");
  };

  const go = async (url, ready) => {
    unframe();
    hideCaption();
    hideCursor();
    const target = new URL(url, location.origin);
    const same = () =>
      location.pathname === target.pathname &&
      [...target.searchParams].every(([k, v]) => new URLSearchParams(location.search).get(k) === v);
    await sleep(220);
    const cutFrom = Date.now();
    if (!same()) {
      navigate(url);
      await waitFor(same);
    }
    if (ready) await waitFor(ready);
    await sleep(450);
    (window.__cuts = window.__cuts || []).push([cutFrom, Date.now()]);
    await sleep(300);
  };

  const title = async (h, p, ms) => {
    const t = root().querySelector(".title");
    t.querySelector("h1").innerHTML = h;
    t.querySelector("p").textContent = p;
    t.classList.add("show");
    mark("title", { h, p });
    await sleep(ms);
  };

  const untitle = async () => {
    root().querySelector(".title").classList.remove("show");
    mark("untitle");
    await sleep(600);
  };

  const run = (names) => {
    document.documentElement.dataset.dir = "running";
    window.__log = [];
    window.__tl = [];
    (async () => {
      for (const name of names) {
        mark("step", { name });
        try {
          await window.__steps[name]();
          window.__log.push(name + ": ok");
        } catch (e) {
          window.__log.push(name + ": " + e);
        }
      }
      document.documentElement.dataset.dir = "done";
    })();
    return "started";
  };

  window.__d = {
    rectOf,
    moveCursorTo,
    tapAt,
    centerOf,
    sleep,
    spot,
    frame,
    unframe,
    caption,
    hideCaption,
    click,
    type,
    go,
    waitFor,
    title,
    untitle,
    hideCursor,
    scrollTo,
    moveCursor,
  };
  window.__run = run;
  root();
  return "ok";
})();
