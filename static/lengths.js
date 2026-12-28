// Word-length pages: the box keeps only the words that have all the typed letters (each as many times as typed).
// Needs words.js for the folding; the words are already in the page, nothing typed leaves the browser.

// Does the folded word have every typed letter?
function hasAll(word, typed) {
	for (const c of typed) {
		const i = word.indexOf(c);
		if (i < 0) return false;
		word = word.slice(0, i) + word.slice(i + 1);
	}
	return true;
}

if (typeof module !== "undefined") module.exports = { hasAll };

if (typeof document !== "undefined") {
	const cfg = JSON.parse(document.getElementById("lengths-cfg").textContent);
	const fold = folder(cfg.fold), plural = new Intl.PluralRules(cfg.lang);
	const $ = (id) => document.getElementById(id);
	const input = $("words-in"), status = $("words-status"), common = $("words-common");
	const chips = [...common.querySelectorAll("span")].map((el) => ({ el, f: fold(el.textContent) }));
	const groups = [...document.querySelectorAll("#words-all details")].map((el) => {
		const p = el.querySelector("p");
		return { el, p, n: el.querySelector("summary span"), open: el.open, words: p.textContent.split(" ").map((w) => ({ w, f: fold(w) })) };
	});
	const total = status.textContent;
	let last = "";

	function render() {
		const typed = letters(input.value, fold, 12);
		if (typed === last) return;
		if (!last) for (const g of groups) g.open = g.el.open;
		last = typed;
		for (const c of chips) c.el.hidden = !hasAll(c.f, typed);
		common.hidden = chips.every((c) => c.el.hidden);
		let sum = 0;
		for (const g of groups) {
			const left = g.words.filter((x) => hasAll(x.f, typed));
			sum += left.length;
			g.p.textContent = left.map((x) => x.w).join(" ");
			g.n.textContent = left.length;
			g.el.hidden = !left.length;
		}
		// Few enough to read: open every letter.
		for (const g of groups) g.el.open = typed && sum <= 300 ? true : g.open;
		$("words-all").hidden = !sum;
		status.textContent = !typed ? total : !sum ? cfg.none
			: (cfg.count[plural.select(sum)] || cfg.count.other).replace("{n}", String(sum).replace(/\B(?=(\d{3})+$)/g, "."));
	}

	input.addEventListener("input", render);
	render();
}
