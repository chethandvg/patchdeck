// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The guide as markup, made from its table (table.js) and its words. One function, used twice: scripts/text.mjs writes it into
// guide.html, so that a search engine, a reader without scripts and the first drawing have every word; the page (page.js)
// makes it again only for another language. No page in it: it runs in Node.

import { LEVELS } from "../setups.js";
import { esc } from "../text.js";
import { GUIDE, MODULES, VALUES } from "./table.js";
import { html } from "./text.js";

/** @typedef {import("./text.js").GuideKey} Key */

/** A text with the app's own names filled in where it holds [a key], set apart as the app's keys are. @param {Key} key */
const say = (key) => named(html(key, VALUES));
/** @param {string} text @returns {string} */
const named = (text) => text.replace(/\[([\w.]+)\]/g, (_whole, key) => {
  const own = html(key, VALUES);
  return /\[[\w.]+\]/.test(own) || own.length > 60 ? named(own) : `<b>${own}</b>`; // a whole sentence of the app's is no name
});
/** @param {string} tag @param {readonly Key[]} keys */
const each = (tag, keys) => keys.map((k) => `<${tag}>${say(k)}</${tag}>`).join("\n");

/** A picture's place: drawn by pictures.js, empty (and then not there at all) without it. `wide`: under its words, not beside them. @param {string} name @param {Key} key @param {boolean} [wide] */
const picture = (name, key, wide) => `<figure class="gd-pic"${wide ? " data-wide" : ""}><div class="gd-desk" data-picture="${name}" role="img" aria-label="${html(key, VALUES)}"></div></figure>`;

/** How each kind of part is written (table.js says what each holds). @type {Readonly<Record<string, (...a: any[]) => string>>} */
const PARTS = {
  p: (...keys) => each("p", keys),
  list: (...keys) => `<ul>\n${each("li", keys)}\n</ul>`,
  steps: (...keys) => `<ol>\n${each("li", keys)}\n</ol>`,
  picture,
  legend: (key) => `<figure class="gd-pic"><dj-legend></dj-legend><figcaption>${say(key)}</figcaption></figure>`,
  levels: () => `<ol class="gd-levels">\n${LEVELS.map((l) => `<li><b>${esc(l.name)}</b> ${esc(l.skill)}</li>`).join("\n")}\n</ol>`,
  modules: () => `<nav aria-label="${html("guide.modules")}">\n<ul>\n${MODULES.map((m) => `<li><a href="#${m.kind}">${say(m.name)}</a></li>`).join("\n")}\n</ul>\n</nav>\n${MODULES.map((m) => `<section id="${m.kind}">\n<h3>${say(m.name)}</h3>\n${each("p", [...(m.says ? [m.says] : []), ...m.more])}${m.picture ? `\n${picture(m.kind, m.name, m.picture === "wide")}` : ""}\n</section>`).join("\n")}`,
  keys: (...rows) => `<table class="gd-keys">\n<tr><th scope="col">${say("guide.keys.key")}</th><th scope="col">${say("guide.keys.does")}</th></tr>\n${rows.map(([k, does]) => `<tr><th scope="row"><kbd>${say(k)}</kbd></th><td>${say(does)}</td></tr>`).join("\n")}\n</table>`,
  can: (...rows) => `<table class="gd-can">\n<tr><th scope="col">${say("guide.devices.what")}</th><th scope="col">${say("guide.devices.without")}</th><th scope="col">${say("guide.devices.here")}</th></tr>\n${rows.map(([what, without, can]) => `<tr><th scope="row">${say(what)}</th><td>${say(without)}</td><td data-can="${can}">–</td></tr>`).join("\n")}\n</table>`,
  do: (...rows) => `<dl>\n${rows.map(([problem, answer]) => `<dt>${say(problem)}</dt>\n<dd>${say(answer)}</dd>`).join("\n")}\n</dl>`,
  link: (key, address) => `<p><a href="${esc(address)}" target="_blank" rel="noopener">${say(key)}</a></p>`,
  sub: (key, ...parts) => `<h3>${say(key)}</h3>\n${parts.map(write).join("\n")}`,
};
/** @param {import("./table.js").Part} part */
const write = ([kind, ...rest]) => PARTS[kind](...rest);

/** The whole guide: its head, the way to each chapter, and the chapters. */
export const guideMarkup = () => `<header class="gd-top">
<p class="gd-name">${html("app.title")}</p>
<h1>${html("help.page.title")}</h1>
<p>${say("guide.about")}</p>
<p class="gd-alone"><a class="pd-key" href="./">${say("guide.open")}</a></p>
</header>
<nav aria-label="${html("guide.contents")}">
<ul>
${GUIDE.map((c) => `<li><a href="#${c.id}">${say(c.title)}</a></li>`).join("\n")}
</ul>
</nav>
${GUIDE.map((c) => `<section id="${c.id}">\n<h2>${say(c.title)}</h2>\n${c.parts.map(write).join("\n")}\n</section>`).join("\n")}
`;

const MARKS = /(<main class="gd" id="guide">)[\s\S]*?(<\/main>)/;
/** guide.html with the guide's words in it. @param {string} page */
export const fillGuide = (page) => page.replace(MARKS, (_whole, open, close) => `${open}\n${guideMarkup()}${close}`);
