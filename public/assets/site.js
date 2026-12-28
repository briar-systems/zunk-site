// the install command for the reader's system, the copy buttons, and the parts on the home page.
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

function open(part) {
  for (const button of document.querySelectorAll("[data-part]")) { button.setAttribute("aria-pressed", String(button === part)); }
  document.getElementById("part-name").textContent = part.dataset.part;
  document.getElementById("part-about").textContent = part.dataset.about;
  document.getElementById("part-eject").textContent = part.dataset.part + " my/" + part.dataset.part;
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) { return; }
  if (button.dataset.os) { pick(button.dataset.os); }
  if (button.dataset.part) { open(button); }
  if (button.classList.contains("copy")) { copy(button); }
});

document.addEventListener("DOMContentLoaded", () => {
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  pick(/^win/i.test(platform) ? "windows" : "unix");
  const first = document.querySelector('[data-part="loop"]');
  if (first) { open(first); }
});
