// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// The app's text table (src/text/en.json) and the lookup every module uses (src/text.js): the checks that keep the table and
// the code in step, each shown failing on a planted fault, and the words that must match what our libraries give (the 24 keys
// of track-analysis, the reasons web-audio-kit's readers refuse a file). The words on the built page: tests/browser/words.mjs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { KIT_TEXT } from '@chethandvg/design-system/text.js';
import init, { key_name } from '@chethandvg/track-analysis/web';
import app from '../../src/text/en.json' with { type: 'json' };
import guide from '../../src/text/guide/en.json' with { type: 'json' };
import lessons from '../../src/text/lessons/en.json' with { type: 'json' };
import { att, both, choices, html, says, t, words } from '../../src/text.js';
import { KINDS } from '../../src/free.js';
import { controlWords, idOf, kindWords, moduleWords, typeOf } from '../../src/names.js';
import { kindOf } from '../../src/rig.js';
import { fraction, sayBars, sayBeats, sayBpm, sayKey, sayLoopBeats, sayShort } from '../../src/units.js';
import { READER_KEYS, readerReason, unreadable } from '../../src/unreadable.js';
import { because, plain, whyOf } from '../../src/why.js';
import { astray, bareWords, codeJoins, codeWhys, codeWords, fillPage, keyUse, keysOf, looseWords, nameUse, openNames, tableProblems } from '../text-check.mjs';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const under = (dir, ending) => readdirSync(new URL(dir, root)).filter((f) => f.endsWith(ending)).map((f) => `${dir}/${f}`);
const PAGES = ['index.html', 'screen.html', 'guide.html'];
/** Every text: the app's table, and the lessons' and the guide's beside it. */
const en = { ...app, ...lessons, ...guide };
const SOURCES = Object.fromEntries([...under('src', '.js'), ...under('src/modules', '.js'), ...under('src/link', '.js'), ...under('src/event', '.js'), ...under('src/lessons', '.js'), ...under('src/guide', '.js'), ...PAGES].map((f) => [f, read(f)]));
/** The design system's sources, by the names scripts/text.mjs gives them. */
const KIT_SOURCES = Object.fromEntries(under('node_modules/@chethandvg/design-system/src', '.js').map((f) => [f.replace('node_modules/@chethandvg/', ''), read(f)]));

test('the table and the code hold the same keys: none unused, none missing; one planted in either is found, and only it', () => {
  assert.ok(Object.keys(en).length > 700 && Object.keys(SOURCES).length > 40);
  assert.deepEqual(keyUse(en, SOURCES, KIT_TEXT), { unused: [], missing: [] });
  assert.deepEqual(keyUse({ ...en, 'zebra.name': 'Zebra' }, SOURCES, KIT_TEXT).unused, ['zebra.name']);
  // a key asked for in each way a module or a page asks, and those only a comment names
  const planted = { 'planted.js': 't("no.such"); html("no.html", { a }); `<i ${att("label", "no.att")}>`;\n  // t("no.comment")\n/** t("no.doc") */', 'planted.html': '<p data-t="no.text" data-t-label="no.label"><!-- <p data-t="no.cut"> -->' };
  assert.deepEqual(keyUse(en, { ...SOURCES, ...planted }, KIT_TEXT).missing, ['no.such (planted.js)', 'no.html (planted.js)', 'no.att (planted.js)', 'no.text (planted.html)', 'no.label (planted.html)']);
  for (const [name, text] of [['a.js', '// t("a.b")\n'], ['a.js', 'x = 1; // was t("a.b")\n'], ['a.js', '/* t("a.b") */ x = 1;'], ['a.js', '/** t("a.b") */'], ['a.js', 'x = "see a.b"; y = `a.b ${x}`;'], ['a.html', '<!-- <p data-t="a.b"></p> -->']]) {
    assert.deepEqual(keyUse({ 'a.b': 'x' }, { [name]: text }).unused, ['a.b'], `named only here, it is not used: ${text}`);
  }
  for (const [name, text] of [['a.js', 'x = { y: "a.b" }; // http://a'], ['a.js', 'x = "//" + `a.b`;'], ['a.html', '<p data-t="a.b"></p>']]) assert.deepEqual(keyUse({ 'a.b': 'x' }, { [name]: text }).unused, [], text);
});

test("the lessons' table and the guide's are asked for only where they are there: in src/lessons/ and src/guide/; a key asked for elsewhere, or that stands in both tables, is found", () => {
  assert.deepEqual([astray(app, lessons, SOURCES), astray(app, guide, SOURCES, 'src/guide/')], [[], []]);
  assert.deepEqual(astray(app, lessons, { ...SOURCES, 'src/main.js': 'tell(t("lessons.stop"));' }), ['"lessons.stop" is a key of the table of src/lessons/, asked for outside it']);
  assert.deepEqual(astray({ ...app, 'lessons.stop': 'Stop' }, lessons, SOURCES), ['"lessons.stop" stands in both tables']);
});

test('every call gives the {names} its text fills (and n for a count), and no other; a name misspelt on either side is found, a call whose values are not written out is left alone', () => {
  assert.deepEqual(nameUse(en, SOURCES, KIT_TEXT), []);
  // the review's case: the table misspells a name that the code gives right; it stood as "{tiem}" on the page
  const misspelt = { ...en, 'load.nofile': en['load.nofile'].replace('{name}', '{nmae}') };
  assert.deepEqual(nameUse(misspelt, SOURCES, KIT_TEXT), ['"load.nofile" in src/main.js: the text fills {nmae}, which the call does not give', '"load.nofile" in src/main.js: the call gives name, which the text does not fill']);
  // the recheck's: a key chosen by ?: (t(mutes[i] ? "drums.muted" : "drums.unmuted", { sound })), a name text.js's own call
  // gives (says), and the design system's own calls against its words (the kit's grid names a cell with a note so)
  const planted = { ...en, 'drums.muted': '{sund} muted', 'app.says': '{who}: {wat}' };
  assert.deepEqual(nameUse(planted, SOURCES, KIT_TEXT).sort(), ['"app.says" in src/text.js: the call gives what, which the text does not fill', '"app.says" in src/text.js: the text fills {wat}, which the call does not give', '"drums.muted" in src/modules/players.js: the call gives sound, which the text does not fill', '"drums.muted" in src/modules/players.js: the text fills {sund}, which the call does not give']);
  assert.deepEqual(nameUse(KIT_TEXT, KIT_SOURCES), []);
  assert.deepEqual(nameUse({ ...KIT_TEXT, 'kit.cell': '{nme}, {note}' }, KIT_SOURCES), ['"kit.cell" in design-system/src/keys.js: the text fills {nme}, which the call does not give', '"kit.cell" in design-system/src/keys.js: the call gives name, which the text does not fill']);
  const table = { 'a.b': 'late by {time}', 'a.c': { one: '{v} bar', other: '{v} bars' }, 'a.d': 'Deck {deck}', 'a.e': 'Play', 'a.f': '{name} added' };
  const calls = 't("a.b", { tiem: 1 }); t("a.c", { v }); html("a.d"); att("label", "a.d", { deck, "n": 2 }); x = words({ e: "a.e", f: "a.f" }); y = choices([["1", "a.e"], ["2", "a.f"]]); t("a.b", { ...all }); t("a.b", values); t("a.b", { [k]: 1 }); t("a.e");';
  // a key chosen between whole keys (?:, nested, || and ??), text() as the design system's, joined() with its {a} and {b}
  const chosen = 't(on ? "a.e" : off ? "a.f" : "a.d", { deck }); text(x || "a.e"); t(y ?? "a.c", { v, n }); t(z && "a.f"); t(on ? k : "a.f"); joined([p, q], "a.g"); joined([p, q], u ? "a.h" : "a.g"); joined([p]);';
  assert.deepEqual(nameUse({ ...table, 'a.g': '{a}. {b}', 'a.h': '{a} {c}' }, { 'x.js': calls, 'p.html': '<p data-t="a.f"></p>', 'y.js': chosen }, KIT_TEXT), [
    '"a.b" in x.js: the text fills {time}, which the call does not give',
    '"a.b" in x.js: the call gives tiem, which the text does not fill',
    '"a.c" in x.js: the text fills {n}, which the call does not give',
    '"a.d" in x.js: the text fills {deck}, which the call does not give',
    '"a.d" in x.js: the call gives n, which the text does not fill',
    '"a.f" in x.js: the text fills {name}, which the call does not give',
    '"a.f" in p.html: the text fills {name}, which the call does not give',
    '"a.e" in y.js: the call gives deck, which the text does not fill',
    '"a.f" in y.js: the text fills {name}, which the call does not give',
    '"a.f" in y.js: the call gives deck, which the text does not fill',
    '"a.h" in y.js: the text fills {c}, which the call does not give',
    '"a.h" in y.js: the call gives b, which the text does not fill',
  ]);
});

test('the table is in order; keys out of order, a "|", an empty text, a count without the plural forms of its language and a {n} in a text that is no count are refused, and a translation that lacks a key, has one more or fills another name', () => {
  assert.deepEqual([tableProblems(app, 'en'), tableProblems(lessons, 'en'), tableProblems(guide, 'en')], [[], [], []]);
  const found = (table, like, lang = 'en') => tableProblems(table, lang, like).join('\n');
  assert.match(found({ b: 'x', a: 'y' }), /"a" stands after "b"/);
  assert.match(found({ a: 'one|two' }), /holds a "\|"/);
  assert.match(found({ a: '' }), /is empty/);
  assert.match(found({ a: { one: 'x' } }), /"a" has the plural forms one; "en" has one other/);
  assert.match(found({ a: 'Removed {n} tracks' }), /"a" fills \{n\} in one text: a count needs its plural forms/);
  const like = { a: '{number} of {name}', b: { one: '{n} bar', other: '{n} bars' } };
  const forms = { a: '{name}: {number}', b: { one: '{n} a', few: '{n} b', many: '{n} d', other: '{n} c' } };
  assert.equal(found(forms, like, 'pl'), '', 'the names in another order, and the plural forms of another language');
  assert.equal(found(like, like, 'pl'), '"b" has the plural forms one other; "pl" has few many one other', 'two forms are not enough for Polish');
  assert.equal(found(forms, like, 'en'), '"b" has the plural forms few many one other; "en" has one other', 'a form the language never picks');
  assert.equal(found({ a: '{name}: {number}', b: '{n}' }, like, 'ja'), '', 'one text will do where the language has one form');
  assert.equal(found({ a: '{number}', c: 'x' }, like), '"a" fills {number}, the English {name number}\n"c" is no key of the English table\n"b" is missing');
});

test('no text is joined in code and no word is written in it; a join or a word planted in the code is found, and only it', () => {
  assert.deepEqual([codeJoins(SOURCES), codeWords(SOURCES)], [[], []]);
  const planted = {
    'planted.js': [
      'say(`${said} ${t("control.map.next")}`);',
      'const face = `${deck} ${num(k + 1)}`;',
      'const option = `${value}:${text(key)}`;',
      'const attribute = `${name}="${html(key)}"`;',
      'tell(`${t("app.route.failed", { why })} Sorry about that.`);',
      'console.warn("Patchdeck: the route could not be set:", err);',
      'throw new Error("the worker stopped");',
      'const file = { title: "A Patchdeck setup", description: "A desk and its modules" };',
      'el.innerHTML = `<p class="pd-a pd-b" aria-label="${x}"><dj-button toggle lamp></dj-button>Two words</p>`;',
      'const ports = "in:left out:bottom", at = ".pd-add summary", style = "position:fixed;inset:0 auto auto 0";',
    ].join('\n'),
  };
  const lines = (found) => found.map((f) => Number(/^planted\.js:(\d+):/.exec(f)?.[1]));
  assert.deepEqual(lines(codeJoins(planted)), [1, 2]);
  assert.deepEqual(lines(codeWords(planted)), [5, 9]);
  // every other way to put texts together, and what is none: a number added, markup, a format's signs, an address, a list of keys
  const joins = ['x = said + " " + t("a.b");', 'x = t("a.b") + ". " + said;', 'x = (t("a.b") + ", ") + `${said}`;', 'said += " " + t("a.b");', 'said += t("a.b"), x = t("a.b") + t("a.c");', 'x = [t("a.b"), said].join(" ");', 'x = names.map((n) => t("a.b", { n })).join(", ");', 'x = [t("a.b"), said].filter(Boolean).join("");', 'x = t("a.b").concat(" ", said);', 'x = `${t("a.b")}${t("a.c")}`;'];
  const none = ['x = i + 1; x += 1;', 'x = "<b>" + t("a.b") + "</b> " + said;', 'x = value + ":" + t("a.b");', 'x = names.map((n) => t("a.b")).join("|");', 'x = parts.join(" "); x = [a, b].join();', 'x = [t("a.b"), said].join("\\n");', 'x = "a" + "b " + said;', 'x = [1, 2].concat(more);', 'x = joined([t("a.b"), said]);'];
  assert.deepEqual(lines(codeJoins({ 'planted.js': [...joins, ...none].join('\n') })), [1, 2, 3, 4, 5, 5, 6, 7, 8, 9, 10]);
});

test("no error is shown in its own words: its reason comes from the table (src/why.js); one planted in the code is found, in each way it could be shown, and only it", () => {
  assert.deepEqual(codeWhys(SOURCES), []);
  const shown = ['tell(t("load.failed", { why: String(err?.message ?? err) }));', 'this.#say(err.message);', 'announce(joined([t("a.b"), e.message]));', 'p.say.textContent = error.message;', 'throw new Error(t("load.refused"));', 'x = Object.assign(new TypeError(joined([a, b])), { code: 1 });'];
  const none = ['tell(err?.plain ? err.message : t("a.b", { why: whyOf(err) }));', 'console.warn("Patchdeck:", err.message);', 'hooks.problem = String(err?.message ?? err);', 'throw new Error("the worker stopped");', 'throw because(t("load.refused"));', 'say(heardWords(last.message));', 'postMessage({ words: err.message });'];
  assert.deepEqual(codeWhys({ 'planted.js': [...shown, ...none].join('\n') }).map((f) => Number(/^planted\.js:(\d+):/.exec(f)?.[1])), [1, 2, 3, 4, 5, 6]);
  // the words themselves: the table's where the error says it carries them, else by the browser's name for it, never its own
  const quiet = console.warn;
  console.warn = () => {};
  try {
    assert.equal(whyOf(because('the deck refused the track')), 'the deck refused the track');
    assert.equal(whyOf(plain('No sound here.')), 'No sound here.');
    assert.equal(whyOf(new DOMException('The request is not allowed by the user agent', 'NotAllowedError')), t('why.allowed'));
    for (const err of [new TypeError('x is undefined'), 'a text', undefined, { name: 'toString' }]) assert.equal(whyOf(err), t('why.unknown'));
  } finally {
    console.warn = quiet;
  }
});

test('the pages hold the table\'s words, put in by scripts/text.mjs: the text of data-t and the attribute of data-t-x, the rest of the page as it is', () => {
  const fill = (markup) => fillPage(markup, (key) => ({ a: 'Play & "go"', b: 'Name' })[key]);
  assert.equal(fill('<p class="x" data-t="a">old</p>'), '<p class="x" data-t="a">Play &amp; &quot;go&quot;</p>');
  assert.equal(fill('<dj-button id="s" data-t-label="b" label="old" toggle></dj-button>'), '<dj-button id="s" data-t-label="b" label="Name" toggle></dj-button>');
  assert.equal(fill('<p data-t-label="b">kept</p><p>kept too</p>'), '<p data-t-label="b" label="Name">kept</p><p>kept too</p>');
  for (const page of PAGES) assert.equal(fillPage(SOURCES[page], t), SOURCES[page], `${page}: run node scripts/text.mjs --write`);
});

test('no style sheet draws a word of its own, and one that does is found', () => {
  for (const sheet of [...under('src', '.css'), ...under('src/modules', '.css'), ...under('src/event', '.css'), ...under('src/lessons', '.css'), ...under('src/guide', '.css')]) assert.deepEqual(looseWords(read(sheet)), [], sheet);
  assert.deepEqual(looseWords('a::after { content: "New"; } b::before { content: "\\200B"; } c::after { content: attr(data-n) "+"; } d { align-content: start; }'), ['New']);
});

test('bareWords finds the words of a marked page that are not the table\'s: shown, filled into a text, or a {name} left open; data and single capitals are none', () => {
  const bare = (text, data) => bareWords([{ text, where: 'here' }], data).map((b) => b.word);
  assert.deepEqual(bare('⟦Play⟧ Zebra ⟪Night bus⟫ 3', ['Night bus']), ['Zebra']);
  assert.deepEqual(bare('⟦Load ⟪match-120.wav⟫ onto deck ⟪A⟫⟧ · 1:27', ['match-120.wav']), []);
  assert.deepEqual(bare('⟦Load ⟪Zebra⟫ onto deck ⟪A⟫⟧'), ['Zebra'], 'a word of the code filled into a text of the table');
  assert.deepEqual(bare('⟦⟪⟦Deck ⟪A⟫⟧⟫: ⟪⟦Sync off⟧⟫⟧'), [], 'a text of the table inside another');
  assert.deepEqual(bare('⟦⟪{name}⟫ is on deck ⟪A⟫⟧'), ['name']);
  assert.deepEqual(bare('1.94 s'), ['s'], 'a unit the code wrote itself');
  assert.deepEqual(bare('⟦app.says⫶⟪⟦deck.name⫶Deck⟧⟫: ⟪Zebra⟫⟧'), ['Zebra'], 'a key before its text is no word of the page');
  assert.deepEqual([...keysOf([{ text: '⟦app.says⫶⟪⟦deck.name⫶Deck⟧⟫: ⟪Zebra⟫⟧' }, { text: 'deck.play ⟦deck.name⫶Deck⟧' }])], ['app.says', 'deck.name']);
  assert.deepEqual(bare('take-2026-12-11-1830-05 · ⟦Exact⟧', [/take-[\d-]+/]), []);
  // a {name} still open, marked or not, wherever it stands (a call the source check cannot read: its values in a variable)
  assert.deepEqual(openNames([{ text: '⟦kit.cell⫶⟪Kick⟫, {note}⟧', where: 'a' }, { text: 'Deck {deck} and {n}', where: 'b' }, { text: '{"from":{"cc":7}} {} { x }', where: 'c' }]), [{ name: 'note', where: 'a' }, { name: 'deck', where: 'b' }, { name: 'n', where: 'b' }]);
});

test('the lookup: plural forms by the count, texts for markup escaped, options of a choice, texts by a value, and what a module says', () => {
  assert.deepEqual([1, 3].map((n) => t('tracks.added', { n })), ['Added 1 track.', 'Added 3 tracks.']);
  assert.equal(t('tracks.added.folder', { n: 2, folder: 'Sets' }), 'Added 2 tracks from “Sets”.');
  assert.equal(html('tracks.choose', { name: '<b>"x"' }), 'Choose &#60;b&#62;&#34;x&#34;');
  assert.equal(att('label', 'deck.play'), 'label="Play"');
  assert.equal(choices([['echo', 'fx.echo'], ['reverb', 'fx.reverb']]), 'options="echo:Echo|reverb:Reverb"');
  assert.deepEqual({ ...words({ full: 'recorder.stop.full' }) }, { full: "the device's storage for this site is full" });
  assert.equal(says('Deck A', t('deck.sync.off')), 'Deck A: Sync off');
  assert.deepEqual([['A'], ['A', 'B'], ['A', 'B', 'C']].map(both), ['A', 'A and B', 'A and B and C']);
  assert.equal(t('kit.remove'), 'Remove', "the kit's words are reached by their keys too");
});

test('the language is chosen as the page starts: English where no table of a wished language is there, whatever the address asks; ?text=marked marks the texts', () => {
  const start = (search, languages) => execFileSync(process.execPath, ['--input-type=module', '-e', `globalThis.location = { search: ${JSON.stringify(search)} }; Object.defineProperty(globalThis, 'navigator', { value: { languages: ${JSON.stringify(languages)} } }); const { language, t } = await import(${JSON.stringify(new URL('src/text.js', root).href)}); console.log(language(), t('tracks.load', { deck: 'A' }));`], { encoding: 'utf8' }).trim();
  assert.equal(start('', ['xx-YY', 'en-GB']), 'en Load A');
  assert.equal(start('?lang=toString', ['constructor']), 'en Load A', 'a name every object has is no language');
  assert.equal(start('?level=1&text=marked', []), 'en ⟦tracks.load⫶Load ⟪A⟫⟧');
});

test('names.js: every kind, every id a desk can have and every control of the rig has a name in words; what a file calls otherwise is quoted as it stands', () => {
  const ids = Object.keys(KINDS).flatMap((type) => [{ deck: 'C' }, { deck: 'C', n: 2 }].map((of) => [type, idOf(type, of)]));
  for (const [type, id] of ids) assert.deepEqual([typeOf(id), /[“”]/.test(moduleWords(id))], [type, false], id);
  assert.deepEqual(['deck:C', 'ch:A', 'cross', 'fx:1', 'fx:2', 'drums', 'drums:2'].map(moduleWords), ['Deck C', 'Channel A', 'Crossfader', 'Effects', 'Effects 2', 'Drum machine', 'Drum machine 2']);
  for (const id of ['zebra', 'fx', 'fx:B', 'pads:1', 'deck', 'deck:', 'cross:2:1', 'constructor', '']) assert.deepEqual([typeOf(id), moduleWords(id)], ['', `“${id}”`], id);
  assert.deepEqual([kindWords('fx'), kindWords('toString')], ['Effects', '“toString”']);
  const unnamed = Object.keys(KINDS).flatMap((type) => Object.keys(kindOf(type)?.controls ?? {}).filter((c) => /[“”]/.test(controlWords(type, c))).map((c) => `${type} ${c}`));
  assert.deepEqual(unnamed, []);
  assert.deepEqual([['deck', 'len1'], ['eq', 'cutLow'], ['drums', 'mute-2'], ['eq', 'power'], ['deck', 'jog'], ['', 'x'], ['deck', 'toString']].map(([type, c]) => controlWords(type, c)), ['Loop 1/2 beat', 'Cut Low', 'Mute Hat', 'Power', 'Place (jog)', '“x”', '“toString”']);
  assert.deepEqual([['deck', 'cues', 2], ['pads', 'pads', 4], ['drums', 'steps', 17], ['drums', 'steps', 63], ['drums', 'steps', 64], ['drums', 'steps', 127], ['synth', 'keys', 0], ['eq', 'low', 1]].map(([type, c, i]) => controlWords(type, c, i)), ['Cue point 3', 'Pad 5', 'Snare, step 2', 'Clap, step 16', 'Steps: Kick, Snare, Hat, Clap 65', 'Steps: Kick, Snare, Hat, Clap 128', 'Key 1', 'Low 2']);
});

test("no worker loads the app's words, since none shows any: each would carry the whole table", () => {
  /** Every module a source imports, itself among them. @param {string} path @param {Set<string>} [seen] */
  const loads = (path, seen = new Set()) => {
    if (seen.has(path)) return seen;
    seen.add(path);
    for (const [, from] of read(path).matchAll(/^(?:import|export)\b[^;]*?from\s+"(\.[^"]+)"/gm)) loads(new URL(from, new URL(path, 'file:///')).pathname.slice(1), seen);
    return seen;
  };
  assert.ok(loads('src/units.js').has('src/text.js'), 'one that does is seen');
  const workers = under('src', '.worker.js');
  assert.ok(workers.length >= 3);
  for (const worker of workers) assert.ok(!loads(worker).has('src/text.js'), `${worker} loads ${[...loads(worker)].join(', ')}`);
});

test('the units are said as before: tempo, beats as fractions, bars, short times', () => {
  assert.deepEqual([0.125, 0.25, 0.75, 1, 1.5, 2].map(sayBeats), ['1/8 beat', '1/4 beat', '3/4 beat', '1 beat', '3/2 beats', '2 beats']);
  assert.deepEqual([0.25, 1 / 3, 1, 4].map(fraction), ['1/4', '1/3', '1', '4']);
  assert.deepEqual([1, 8].map(sayBars), ['1 bar', '8 bars']);
  assert.deepEqual([0.2419, 0.9996, 1.9355].map(sayShort), ['242 ms', '1000 ms', '1.94 s']);
  assert.equal(sayBpm(123.96), '124.0 BPM');
  // a loop's length: rounded once, so the plural goes with the number said (a loop set by hand a hair off one beat)
  assert.deepEqual([0.5, 0.5004, 1, 1.0004, 0.75, 2.996, 16].map(sayLoopBeats), ['1/2 beat', '1/2 beat', '1 beat', '1 beat', '0.75 beats', '3 beats', '16 beats']);
  // halved down to a sixteenth: a fraction, exact or with the float noise of a loop kept in seconds (deck A at 123.7 BPM, from
  // 100.3 s), never "0.13 beats" or "0.12 beats"; a length on a sixteenth that is no half of a half stays in digits
  assert.deepEqual([0.125, 0.12500000000000258, 0.12499999999999742, 0.0625, 0.06249999999998664, 0.375].map(sayLoopBeats), ['1/8 beat', '1/8 beat', '1/8 beat', '1/16 beat', '1/16 beat', '0.38 beats']);
  // a loop set by hand: only a sixteenth is a fraction, and nothing is said as "0 beats" (the text lane's recheck: "1/10 beat", "1/100 beat", "0 beats")
  assert.deepEqual([0.1, 0.005, 0.004, 0.995, 0.25, 1 / 3].map(sayLoopBeats), ['0.1 beats', '0.01 beats', 'less than 0.01 beats', '0.99 beats', '1/4 beat', '0.33 beats']);
});

test('texts said one after the other are joined through the table, never in code: a table that joins its own way shows it in what a refused desk and the level line say', async (t2) => {
  const [{ useText }, { TABLE, engineLimits }, { fromSaved, levelsHeld }, { LEVELS }] = await Promise.all([import('@chethandvg/design-system/text.js'), import('../../src/device.js'), import('../../src/free.js'), import('../../src/setups.js')]);
  const limits = engineLimits(TABLE.small, 48000);
  const said = () => [fromSaved({ version: 2 }, limits).error, levelsHeld(LEVELS, { ...limits, decks: 1 }).words.split('Level 4')[0]];
  assert.deepEqual(said(), ['This desk cannot be loaded: the file has no "format"; the file has no "name"; the file has no "modules".', 'Level 2 needs 2 decks, and this device holds one deck at most. Level 3 needs 2 decks, and this device holds one deck at most. ']);
  t2.after(() => useText(en));
  useText({ ...en, 'kit.problems': '{a} / {b}', 'kit.sentences.stopped': '{a} | {b}' });
  assert.deepEqual(said(), ['This desk cannot be loaded: the file has no "format" / the file has no "name" / the file has no "modules".', 'Level 2 needs 2 decks, and this device holds one deck at most. | Level 3 needs 2 decks, and this device holds one deck at most. | ']);
});

test('a count of one is said in the singular, and others in the plural', () => {
  assert.deepEqual([1, 2].map((n) => t('master.find.found', { n })), ['1 output found: choose it for your headphones', '2 outputs found: choose the one for your headphones']);
  assert.deepEqual([1, 5].map((n) => t('synth.delay', { n, time: '37 ms' })), ['Key to sound: 37 ms, from 1 key so far, as this browser reports its output', 'Key to sound: 37 ms, the middle of the last 5 keys, as this browser reports its output']);
  assert.deepEqual([1, 1.5].map((n) => t('deck.loop.seconds', { n })), ['1 second', '1.5 seconds']);
});

test("the table names each of the 24 keys as track-analysis does, and a name it does not know is shown as it is", async () => {
  await init({ module_or_path: readFileSync(new URL('node_modules/@chethandvg/track-analysis/pkg/web/track_analysis_wasm_bg.wasm', root)) });
  const given = [false, true].flatMap((minor) => Array.from({ length: 12 }, (_, tonic) => key_name(tonic, minor)));
  assert.equal(new Set(given).size, 24);
  assert.deepEqual(given.map(sayKey), given);
  assert.deepEqual(Object.keys(en).filter((k) => k.startsWith('key.')).length, 24);
  assert.equal(sayKey('H'), 'H');
});

test("every reason our own readers give for refusing a file has its words here, and a file refused says them", () => {
  const kit = new URL('node_modules/@chethandvg/web-audio-kit/js/', root);
  const given = new Set(['alac.js', 'mp4.js', 'decode.js'].flatMap((f) => [...readFileSync(new URL(f, kit), 'utf8').matchAll(/refusal\('([a-z-]+)'/g)].map((m) => m[1])));
  assert.deepEqual(Object.keys(READER_KEYS).sort(), [...given].sort());
  assert.equal(readerReason(Object.assign(new Error('the file is damaged 1:23 into its sound'), { reader: 'alac reader', code: 'damaged-at', values: { seconds: 83.4 } })), 'the file is damaged 1:23 into its sound');
  assert.equal(readerReason(new Error('not ours')), undefined);
  assert.equal(unreadable('a.m4a', 'Apple Lossless (ALAC)', { reason: readerReason({ reader: 'alac reader', code: 'bits', values: { bits: 8 } }) }), '“a.m4a” holds Apple Lossless (ALAC), but its sound could not be read: it has 8-bit samples; 16, 20, 24 and 32 bits are read. It was not loaded.');
});
