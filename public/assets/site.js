// the install command for the reader's system, the copy buttons, and navigation.
// every page works without this: both commands are shown then, and the parts are a list
"use strict";

document.documentElement.classList.add("js");

function pick(os) {
  for (const line of document.querySelectorAll(".line[data-for]")) { line.classList.toggle("is-on", line.dataset.for === os); }
  for (const button of document.querySelectorAll(".pick button")) { button.setAttribute("aria-pressed", String(button.dataset.os === os)); }
}

async function copy(button) {
  let said = "Copied";
  try { await navigator.clipboard.writeText(button.parentElement.querySelector("code").textContent); }
  catch { said = "Failed"; }
  button.textContent = said;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { button.textContent = "Copy"; }, 1500);
}

// the session is a list of annotated captures until the view switcher is ready
function session(views) {
  const buttons = views.querySelectorAll("button");
  function show(selected) {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button === selected));
      document.getElementById(button.getAttribute("aria-controls")).hidden = button !== selected;
    }
  }
  for (const button of buttons) { button.addEventListener("click", () => show(button)); }
  show(buttons[0]);
  views.closest(".session").classList.add("ready");
}

function selectPart(part) {
  for (const button of document.querySelectorAll("[data-part]")) { button.setAttribute("aria-pressed", String(button === part)); }
  // on narrow screens the description follows its group rather than all the groups
  part.closest("ul").after(document.querySelector(".part"));
  document.getElementById("part-name").textContent = part.dataset.part;
  document.getElementById("part-about").textContent = part.dataset.about;
  document.getElementById("part-eject").textContent = part.dataset.part + " my/" + part.dataset.part;
}

// collapsed navigation is an enhancement. the same lists stay visible on wide screens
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
  closeMenus();
  if (expand) { toggle.setAttribute("aria-expanded", "true"); }

  const button = event.target.closest("button");
  if (!button) { return; }
  if (button.dataset.os) { pick(button.dataset.os); }
  if (button.dataset.part) { selectPart(button); }
  if (button.classList.contains("copy")) { copy(button); }
});

// follow the article without moving focus or changing the fragment in the address bar
function trackSection() {
  const links = Array.from(document.querySelectorAll("#sections a"));
  const headings = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  let current;
  function update() {
    const index = headings.findLastIndex((heading) => heading.getBoundingClientRect().top <= 100);
    const next = links[index];
    if (current === next) { return; }
    if (current) { current.removeAttribute("aria-current"); }
    current = next;
    if (!current) { return; }
    current.setAttribute("aria-current", "location");

    // scroll only the index, not the article or a focused menu
    const nav = current.closest("ul");
    if (nav.scrollHeight <= nav.clientHeight || nav.contains(document.activeElement)) { return; }
    const bounds = nav.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < bounds.top) { nav.scrollTop += item.top - bounds.top; }
    if (item.bottom > bounds.bottom) { nav.scrollTop += item.bottom - bounds.bottom; }
  }
  update();
  window.addEventListener("scroll", update, { passive: true });
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("sections")) {
    trackSection();
    // only code and tables too wide for the article need a tab stop for scrolling
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target.scrollWidth > target.clientWidth) { target.tabIndex = 0; }
        else { target.removeAttribute("tabindex"); }
      }
    });
    for (const block of document.querySelectorAll("article pre, article .scroll")) { observer.observe(block); }
  }
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  pick(/^win/i.test(platform) ? "windows" : "unix");
  const views = document.querySelector(".views");
  if (views) { session(views); }
  const first = document.querySelector('[data-part="loop"]');
  if (first) { selectPart(first); }
});
