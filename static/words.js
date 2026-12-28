// "Words from letters" helper: finds every listed word the typed letters can make. Language-neutral:
// the page's <script type="application/json" id="words-cfg"> gives the list, the letter folding and the texts.
// The list loads on the first keystroke; nothing typed leaves the browser.

// Lines of a served list file, without its "#" notice.
const rows = (text) => text.split("\n").filter((l) => l && l[0] !== "#" && l[0] !== "\ufeff");

// Front-coded list (see site/words/build_ro.py): each line is the count of leading letters shared with
// the previous word (0-9), then the rest.
function decode(text) {
	let prev = "";
	return rows(text).map((line) => (prev = prev.slice(0, +line[0]) + line.slice(1)));
}

// How common each word is (0-9), one line per word of the list, in the same order.
const decodeBands = (text) => rows(text).map(Number);

const folder = (map) => (s) => Array.from(s.toLowerCase(), (c) => map[c] ?? c).join("");

// Letters the visitor typed, folded, letters only, at most max of them.
function letters(input, fold, max) {
	return Array.from(fold(input)).filter((c) => /\p{L}/u.test(c)).slice(0, max).join("");
}

// index(words, fold, lang, bands) -> find(letters): words whose folded letters are all among the typed
// ones, each typed letter used at most once; longest first, then most common, then alphabetical.
function index(words, fold, lang, bands = []) {
	const alpha = new Map(), entries = [];
	words.forEach((w, i) => {
		const f = fold(w);
		let mask = 0;
		for (const c of f) {
			if (!alpha.has(c)) alpha.set(c, alpha.size);
			mask |= 1 << (alpha.get(c) & 31);
		}
		entries.push({ w, f, mask, b: bands[i] || 0 });
	});
	const order = new Intl.Collator(lang).compare;
	return function find(typed, min = 2) {
		const have = new Map();
		let mask = 0;
		for (const c of typed) {
			have.set(c, (have.get(c) || 0) + 1);
			if (alpha.has(c)) mask |= 1 << (alpha.get(c) & 31);
		}
		const out = [];
		for (const e of entries) {
			if (e.f.length > typed.length || e.f.length < min || (e.mask & ~mask)) continue;
			const left = new Map(have);
			let ok = true;
			for (const c of e.f) {
				const n = left.get(c) || 0;
				if (!n) { ok = false; break; }
				left.set(c, n - 1);
			}
			if (ok) out.push(e);
		}
		return out.sort((a, b) => b.f.length - a.f.length || b.b - a.b || order(a.w, b.w)).map((e) => e.w);
	};
}

if (typeof module !== "undefined") module.exports = { decode, decodeBands, folder, letters, index };

if (typeof document !== "undefined" && document.getElementById("words-cfg")) {
	const cfg = JSON.parse(document.getElementById("words-cfg").textContent);
	const ui = cfg.ui, fold = folder(cfg.fold), plural = new Intl.PluralRules(cfg.lang);
	const $ = (id) => document.getElementById(id);
	const input = $("words-in"), tiles = $("words-tiles"), status = $("words-status"), lens = $("words-lens"), out = $("words-out");
	const fmt = (s, n) => s.replace("{n}", n);
	let find = null, loading = null, only = 0, last = "";

	function load() {
		const get = (url) => fetch(url).then((r) => {
			if (!r.ok) throw new Error(r.status);
			return r.text();
		});
		loading ||= Promise.all([get(cfg.list), get(cfg.freq)]).then(([t, b]) => {
			find = index(decode(t), fold, cfg.lang, decodeBands(b));
		}).catch(() => {
			loading = null;
			status.textContent = ui.failed;
		});
		return loading;
	}

	const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

	function render() {
		const typed = letters(input.value, fold, cfg.max);
		tiles.innerHTML = Array.from(typed, (c) => `<span>${esc(c)}</span>`).join("");
		tiles.dataset.count = typed.length ? fmt(ui.used, typed.length).replace("{max}", cfg.max) : "";
		if (!typed) { status.textContent = ""; lens.innerHTML = out.innerHTML = ""; last = ""; return; }
		if (!find) { status.textContent = ui.loading; load().then(render); return; }
		if (typed === last) return;
		last = typed;
		const found = find(typed, cfg.min);
		const groups = new Map();
		for (const w of found) {
			const n = Array.from(fold(w)).length;
			if (!groups.has(n)) groups.set(n, []);
			groups.get(n).push(w);
		}
		if (!groups.has(only)) only = 0;
		status.textContent = found.length ? fmt(ui.count[plural.select(found.length)] || ui.count.other, found.length) : ui.none;
		lens.hidden = groups.size < 2;
		lens.innerHTML = [0, ...groups.keys()].map((n) =>
			`<button type="button" aria-pressed="${n === only}" data-n="${n}">${n ? fmt(ui.lenShort, n) : ui.all}</button>`).join("");
		out.innerHTML = [...groups].filter(([n]) => !only || n === only).map(([n, ws]) => {
			const full = n === typed.length;
			return `<section class="words-group${full ? " full" : ""}"><h3>${fmt(full ? ui.groupAll : ui.group, n)}</h3><p>${ws.map((w) => `<span>${esc(w)}</span>`).join(" ")}</p></section>`;
		}).join("");
	}

	input.addEventListener("input", render);
	lens.addEventListener("click", (ev) => {
		const b = ev.target.closest("button");
		if (!b) return;
		only = +b.dataset.n;
		last = "";
		render();
	});
	document.querySelectorAll("[data-try]").forEach((b) => b.addEventListener("click", () => {
		input.value = b.dataset.try;
		render();
		input.focus({ preventScroll: true });
		const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
		window.scrollTo({ top: input.getBoundingClientRect().top + scrollY - 120, behavior: smooth ? "smooth" : "auto" });
	}));
	// ?litere=sarpe (the param the page names) fills the box, so a link can show a ready search.
	const pre = new URLSearchParams(location.search).get(cfg.param);
	if (pre) input.value = pre;
	if (input.value) render();
}
