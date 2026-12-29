// Interactive mach-compiled wasm32 fluid terminal field, install picker,
// clipboard copy, agent prompt copy, patchbay inspector, mod recipe switcher,
// session viewer, and docs scrollspy.
"use strict";

document.documentElement.classList.add("js");

let fieldApi = null;

const AGENT_PROMPT = "Read https://zunk.dev/agent.txt and inspect https://github.com/briar-systems/zunk (read-only research only: do not install zunk or change any files). Summarize what zunk is, how its hardcoded core differs from its 30 pre-packaged extensions and third-party overrides, and honestly compare zunk's moddability and transparency against the agent harness you are currently running in.";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function pickOs(os) {
  for (const line of document.querySelectorAll(".line[data-for]")) {
    line.classList.toggle("is-on", line.dataset.for === os);
  }
  for (const button of document.querySelectorAll(".pick button")) {
    button.setAttribute("aria-pressed", String(button.dataset.os === os));
  }
}

async function copyCommand(button) {
  const code = button.parentElement.querySelector("code");
  if (!code) { return; }
  let label = "Copied";
  try { await navigator.clipboard.writeText(code.textContent); }
  catch { label = "Failed"; }
  button.textContent = label;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = "Copy"; }, 1600);
}

async function copyAgentPrompt(button) {
  let label = "Prompt copied";
  try { await navigator.clipboard.writeText(AGENT_PROMPT); }
  catch { label = "Copy failed"; }
  button.textContent = label;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = "Send to your agent"; }, 1800);
}

function initTabGroup(container, readyTarget) {
  const buttons = Array.from(container.querySelectorAll("button[aria-controls]"));
  if (buttons.length === 0) { return; }

  function show(selected) {
    for (const button of buttons) {
      const on = button === selected;
      button.setAttribute("aria-pressed", String(on));
      const panel = document.getElementById(button.getAttribute("aria-controls"));
      if (panel) { panel.hidden = !on; }
    }
  }

  for (const button of buttons) {
    button.addEventListener("click", () => show(button));
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") { return; }
      event.preventDefault();
      const idx = buttons.indexOf(button);
      const next = buttons[(idx + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length];
      show(next);
      next.focus();
    });
  }

  show(buttons[0]);
  if (readyTarget) { readyTarget.classList.add("ready"); }
}

const TONE_INDEX = { red: 1, green: 2, blue: 3, yellow: 4 };

function selectPart(part, fireBurst) {
  for (const button of document.querySelectorAll("[data-part]")) {
    button.setAttribute("aria-pressed", String(button === part));
  }
  const name = document.getElementById("part-name");
  const about = document.getElementById("part-about");
  const mod = document.getElementById("part-mod");
  const role = document.getElementById("part-role");
  const badge = document.getElementById("part-badge");
  const chip = document.getElementById("part-chip");
  const eject = document.getElementById("part-eject");
  const optNote = document.getElementById("part-opt-note");
  const optCode = document.getElementById("part-opt-code");
  if (!name || !about || !eject) { return; }

  const id = part.dataset.part;
  const opt = part.dataset.opt === "true";
  const group = part.closest(".ext-group");
  const tone = group ? group.dataset.tone : "red";

  name.textContent = id;
  about.textContent = part.dataset.about;
  if (mod) { mod.textContent = part.dataset.mod || ""; }
  if (role) { role.textContent = part.dataset.role || ""; }
  if (badge) { badge.textContent = opt ? "opt-in" : "default"; }
  if (chip) { chip.className = "chip chip-" + tone; }
  eject.textContent = "zunk eject " + id + " my/" + id;
  if (optNote && optCode) {
    optNote.hidden = !opt;
    optCode.textContent = "[ext] " + id + " = true";
  }

  if (fireBurst && fieldApi) {
    fieldApi.burst(TONE_INDEX[tone] || 1);
  }
}

function syncShotLinks() {
  const light = window.matchMedia("(prefers-color-scheme: light)");
  function apply() {
    for (const link of document.querySelectorAll('a[href^="/assets/shot/"]')) {
      const href = link.getAttribute("href");
      if (light.matches) { link.setAttribute("href", href.replace("-dark.webp", "-light.webp")); }
      else { link.setAttribute("href", href.replace("-light.webp", "-dark.webp")); }
    }
  }
  apply();
  light.addEventListener("change", apply);
}

// Drive the full-width hero terminal canvas from src/wasm/field.mach compiled to wasm32
async function initField() {
  const canvas = document.getElementById("field-canvas");
  if (!canvas || typeof WebAssembly !== "object") { return; }
  const host = canvas.closest(".hero-stage");
  const ctx = canvas.getContext("2d");
  if (!host || !ctx) { return; }

  let wasm;
  try {
    const resp = await fetch("/assets/field.wasm");
    if (!resp.ok) { return; }
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasm = instance.exports;
  } catch {
    return;
  }

  const GLYPHS = ["", "·", "~", "-", "|", "/", "\\", ":", "+", "*", "=", "%", "#"];
  const TONES_DARK = ["", "#F43F3C", "#36D35B", "#4284FA", "#FFDC24"];
  const TONES_LIGHT = ["", "#E02E2B", "#1FA340", "#2A6CE8", "#C99600"];
  const CELL_W = 16;
  const CELL_H = 22;

  const lightQuery = window.matchMedia("(prefers-color-scheme: light)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let cols = 80;
  let rows = 30;
  let dpr = 1;
  const running = !reducedMotion.matches;
  let lastStep = 0;
  let raf = 0;

  let dragging = false;
  let prevClientX = null;
  let prevClientY = null;
  let dragTone = 1;

  function resize() {
    const rect = host.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    cols = Math.max(16, Math.min(160, Math.ceil(rect.width / CELL_W)));
    rows = Math.max(8, Math.min(64, Math.ceil(rect.height / CELL_H)));
    wasm.init(cols, rows);
    for (let i = 0; i < 14; i++) { wasm.step(); }
    draw();
  }

  function draw() {
    const rect = host.getBoundingClientRect();
    const isLight = lightQuery.matches;
    const ptr = wasm.buf_ptr();
    const count = cols * rows;
    const buf = new Uint8Array(wasm.memory.buffer, ptr, count * 4);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.font = '500 13px "Martian Mono", ui-monospace, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const neutralRgb = isLight ? "74,72,66" : "150,150,145";
    const tones = isLight ? TONES_LIGHT : TONES_DARK;
    const ox = (rect.width - cols * CELL_W) * 0.5;
    const oy = (rect.height - rows * CELL_H) * 0.5;

    for (let r = 0; r < rows; r++) {
      const cy = oy + r * CELL_H + CELL_H * 0.5;
      for (let c = 0; c < cols; c++) {
        const o = (r * cols + c) * 4;
        const g = buf[o];
        if (g === 0 || g >= GLYPHS.length) { continue; }
        const tone = buf[o + 1];
        const energy = buf[o + 2];
        if (energy < 8) { continue; }
        const cx = ox + c * CELL_W + CELL_W * 0.5;

        if (tone === 0) {
          ctx.fillStyle = "rgba(" + neutralRgb + "," + ((energy / 255) * (isLight ? 0.42 : 0.4)).toFixed(3) + ")";
          ctx.fillText(GLYPHS[g], cx, cy);
        } else {
          ctx.globalAlpha = Math.min(1, (energy / 255) * (isLight ? 0.94 : 0.96));
          ctx.fillStyle = tones[tone] || tones[1];
          ctx.fillText(GLYPHS[g], cx, cy);
          ctx.globalAlpha = 1;
        }
      }
    }
    ctx.restore();
  }

  function loop(now) {
    if (!running) { raf = 0; return; }
    if (now - lastStep >= 42) {
      wasm.step();
      draw();
      lastStep = now;
    }
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (!running) { return; }
    if (!raf) { raf = requestAnimationFrame(loop); }
  }

  function toCell(clientX, clientY) {
    const rect = host.getBoundingClientRect();
    const ox = (rect.width - cols * CELL_W) * 0.5;
    const oy = (rect.height - rows * CELL_H) * 0.5;
    return [
      Math.floor((clientX - rect.left - ox) / CELL_W),
      Math.floor((clientY - rect.top - oy) / CELL_H),
    ];
  }

  function endDrag() {
    if (!dragging) { return; }
    dragging = false;
    host.classList.remove("is-dragging");
  }

  host.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.target.closest("a, button, input, code, pre, .install")) { return; }
    event.preventDefault();
    const sel = window.getSelection && window.getSelection();
    if (sel) { sel.removeAllRanges(); }
    dragging = true;
    host.classList.add("is-dragging");
    dragTone = (dragTone % 4) + 1;
    prevClientX = event.clientX;
    prevClientY = event.clientY;
    const [cx, cy] = toCell(event.clientX, event.clientY);
    if (typeof wasm.splat === "function") {
      wasm.splat(cx, cy, 0, 0, dragTone, 4);
    }
    if (host.setPointerCapture) {
      try { host.setPointerCapture(event.pointerId); }
      catch {}
    }
    if (!running) { wasm.step(); draw(); }
  });

  host.addEventListener("pointermove", (event) => {
    const [cx, cy] = toCell(event.clientX, event.clientY);
    const dx = prevClientX === null ? 0 : event.clientX - prevClientX;
    const dy = prevClientY === null ? 0 : event.clientY - prevClientY;
    prevClientX = event.clientX;
    prevClientY = event.clientY;

    if (dragging) {
      event.preventDefault();
      if (typeof wasm.splat === "function") {
        wasm.splat(cx, cy, clamp(dx * 0.45, -14, 14), clamp(dy * 0.45, -14, 14), dragTone, 4);
      }
      if (!running) { wasm.step(); draw(); }
    } else if (dx !== 0 || dy !== 0) {
      if (typeof wasm.splat === "function") {
        wasm.splat(cx, cy, clamp(dx * 0.16, -6, 6), clamp(dy * 0.16, -6, 6), 0, 2);
      }
      if (!running) { wasm.step(); draw(); }
    }
  });

  host.addEventListener("pointerup", endDrag);
  host.addEventListener("pointercancel", endDrag);
  host.addEventListener("lostpointercapture", endDrag);
  host.addEventListener("pointerleave", () => {
    if (!dragging) {
      prevClientX = null;
      prevClientY = null;
    }
  });

  fieldApi = {
    burst(tone) {
      const cx = Math.floor(cols * (0.2 + Math.random() * 0.6));
      const cy = Math.floor(rows * (0.2 + Math.random() * 0.6));
      const fx = (Math.random() - 0.5) * 6;
      const fy = (Math.random() - 0.5) * 6;
      if (typeof wasm.splat === "function") {
        wasm.splat(cx, cy, fx, fy, tone, 5);
      }
      if (!running) { wasm.step(); draw(); }
    }
  };

  new ResizeObserver(resize).observe(host);
  lightQuery.addEventListener("change", draw);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
    else if (!document.hidden && running) { start(); }
  });

  resize();
  start();
}

function closeMenus() {
  for (const toggle of document.querySelectorAll('.toggle[aria-expanded="true"]')) {
    toggle.setAttribute("aria-expanded", "false");
  }
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") { return; }
  const toggle = document.querySelector('.toggle[aria-expanded="true"]');
  if (toggle) { closeMenus(); toggle.focus(); }
});

document.addEventListener("click", (event) => {
  const toggle = event.target.closest(".toggle");
  const expand = toggle && toggle.getAttribute("aria-expanded") === "false";
  if (!event.target.closest(".tui-tabs") && !event.target.closest(".docs nav")) {
    closeMenus();
  } else if (toggle) {
    closeMenus();
  }
  if (expand) { toggle.setAttribute("aria-expanded", "true"); }

  const button = event.target.closest("button");
  if (!button) { return; }
  if (button.dataset.os) { pickOs(button.dataset.os); }
  if (button.dataset.part) { selectPart(button, true); }
  if (button.classList.contains("copy")) { copyCommand(button); }
  if (button.classList.contains("agent-copy")) { copyAgentPrompt(button); }
});

function trackSection() {
  const links = Array.from(document.querySelectorAll("#sections a"));
  if (links.length === 0) { return; }
  const headings = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  let current;
  function update() {
    const index = headings.findLastIndex((h) => h && h.getBoundingClientRect().top <= 110);
    const next = links[index < 0 ? 0 : index];
    if (current === next) { return; }
    if (current) { current.removeAttribute("aria-current"); }
    current = next;
    if (!current) { return; }
    current.setAttribute("aria-current", "location");

    const nav = current.closest("ul");
    if (!nav || nav.scrollHeight <= nav.clientHeight || nav.contains(document.activeElement)) { return; }
    const bounds = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < bounds.top) { nav.scrollTop += item.top - bounds.top; }
    if (item.bottom > bounds.bottom) { nav.scrollTop += item.bottom - bounds.bottom; }
  }
  update();
  window.addEventListener("scroll", update, { passive: true });
}

document.addEventListener("DOMContentLoaded", () => {
  syncShotLinks();
  initField();

  if (document.getElementById("sections")) {
    trackSection();
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target.scrollWidth > target.clientWidth) { target.tabIndex = 0; }
        else { target.removeAttribute("tabindex"); }
      }
    });
    for (const block of document.querySelectorAll("article pre, article .scroll")) {
      observer.observe(block);
    }
  }

  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  pickOs(/^win/i.test(platform) ? "windows" : "unix");

  const stageViews = document.querySelector(".stage-views");
  if (stageViews) { initTabGroup(stageViews, stageViews.closest(".stage")); }

  const recipeTabs = document.querySelector(".recipe-tabs");
  if (recipeTabs) { initTabGroup(recipeTabs, null); }

  const first = document.querySelector('[data-part="loop"]');
  if (first) { selectPart(first, false); }
});
