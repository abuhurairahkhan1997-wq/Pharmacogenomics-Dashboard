/*
 * app.js: connects the filters to the page.
 * Every filter change runs update(), which chooses the pairs once and then
 * redraws everything from that same selection, so the figures always agree.
 */
(function () {
  "use strict";

  const data = PGX_DATA;
  const pairs = Metrics.buildPairs(data);
  const $ = (id) => document.getElementById(id);
  const PAGES = ["overview", "pairs", "results", "about"];
  const CHANGE = { dose: "Dose", drug: "Another medicine", other: "Other advice", none: "No change flagged", named: "Gene named only" };
  const FILTERS = { search: $("f-search"), gene: $("f-gene"), org: $("f-org"), change: $("f-change"), strength: $("f-strength") };
  const FIRST_ROWS = 25;

  // ---------- Small helpers ----------
  const number = (n) => n.toLocaleString("en-GB");
  const plural = (n, word) => `${number(n)} ${word}${n === 1 ? "" : "s"}`;
  const percent = (part, all) => (all ? `${Math.round((100 * part) / all)}%` : "0%");
  /* Make an element. Text always goes in as text, so data can never act as HTML. */
  function make(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }
  const listWords = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

  // ---------- Bars ----------
  /* rows: [{ label, value, text, title, onClick }]. The label and value are real text. */
  function bars(box, rows, most = Math.max(...rows.map((r) => r.value), 1)) {
    box.replaceChildren(...rows.map((r) => {
      const fill = make("i");
      fill.style.width = `${(78 * r.value) / most}%`;
      fill.hidden = !r.value;
      const row = make(r.onClick ? "button" : "div", "bar", make("span", "name", r.label), make("span", "track", fill, r.text || number(r.value)));
      if (r.onClick) { row.type = "button"; row.addEventListener("click", r.onClick); }
      if (r.title) row.title = r.title;
      return row;
    }));
  }

  // ---------- Labels for what is asked ----------
  function tags(cell) {
    if (!cell) return make("span", "quiet", "–");
    if (!cell.lines) return make("span", "quiet", CHANGE.named);
    if (!cell.changes.length) return make("span", "quiet", CHANGE.none);
    return make("span", "", ...cell.changes.map((c) => make("span", `tag ${c}`, CHANGE[c])));
  }

  function pairTable(table, rows, { showGene, label }) {
    const head = make("tr", "", ...(showGene ? ["Gene"] : []).concat("Medicine", Metrics.ORGS).map((h) => {
      const th = make("th", "", h); th.scope = "col"; return th;
    }));
    const body = rows.map((p) => {
      const open = make("button", "open", p.drug);
      open.type = "button";
      open.setAttribute("aria-label", `${p.drug} and ${p.gene}: read the guidance`);
      const also = p.also && p.also.size ? make("span", "also", `Also depends on ${listWords([...p.also].sort())}`) : null;
      const row = make("tr", "", ...(showGene ? [make("td", "", make("strong", "", p.gene))] : []), make("td", "", open, also),
        ...Metrics.ORGS.map((org) => { const td = make("td", p.orgs[org] ? "" : "gap", tags(p.orgs[org])); td.dataset.name = org; return td; }));
      row.addEventListener("click", () => openDetail(p.gene, p.drug, label));
      return row;
    });
    table.replaceChildren(make("thead", "", head), make("tbody", "", ...body));
  }

  // ---------- Pages and the web address ----------
  /* The address remembers the page and the filters, so a view can be shared:
     #pairs?gene=CYP2D6&org=CPIC */
  let page = "overview";
  let showAll = false;
  const values = () => Object.fromEntries(Object.entries(FILTERS).map(([k, box]) => [k, box.value]));

  function address() {
    const settings = new URLSearchParams(Object.entries(page === "results" ? { gene: $("r-gene").value, result: $("r-label").value } : page === "about" ? {} : values()).filter(([, v]) => v));
    return `#${page}${[...settings].length ? `?${settings}` : ""}`;
  }
  function saveAddress() { history.replaceState(null, "", address()); }

  function readAddress() {
    const [name, query] = location.hash.slice(1).split("?");
    page = PAGES.includes(name) ? name : "overview";
    const wanted = new URLSearchParams(query || "");
    const choose = (box, value) => { box.value = value; if (box.selectedIndex === -1) box.selectedIndex = 0; };
    if (page === "results") {
      if (wanted.has("gene")) choose($("r-gene"), wanted.get("gene"));
      fillResults();
      if (wanted.has("result")) choose($("r-label"), wanted.get("result"));
    } else if (query !== undefined) {
      for (const [key, box] of Object.entries(FILTERS)) {
        if (box.tagName === "SELECT") choose(box, wanted.get(key) || ""); else box.value = wanted.get(key) || "";
      }
    }
    showPage();
  }

  function showPage() {
    for (const name of PAGES) $(`v-${name}`).hidden = name !== page;
    for (const link of document.querySelectorAll("nav a")) {
      if (link.hash === `#${page}`) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    }
    $("filters").hidden = $("status").hidden = page === "results" || page === "about";
    if (page === "results") drawResults(); else update();
  }
  function goTo(name) { page = name; showPage(); window.scrollTo(0, 0); }

  // ---------- Overview and pairs ----------
  let chosen = [];

  function update() {
    chosen = Metrics.filterPairs(pairs, values());
    const none = chosen.length === 0;
    $("status").textContent = none ? "No pairs match these filters. Try removing one, or reset them."
      : `Showing ${number(chosen.length)} of ${number(pairs.length)} pairs.`;
    if (page === "overview") drawOverview(none);
    if (page === "pairs") drawPairs();
    saveAddress();
  }

  function drawOverview(none) {
    const k = Metrics.kpis(chosen);
    $("k-pairs").textContent = number(k.pairs);
    $("k-drugs").textContent = number(k.drugs);
    $("k-genes").textContent = number(k.genes);
    $("k-change").textContent = number(k.change);
    $("k-three").textContent = number(k.allThree);
    document.querySelector("#v-overview .grid").hidden = none;
    if (none) return;
    const note = (id, text) => { $(id).querySelector(".note").textContent = text; };
    const chart = (id) => $(id).querySelector(".chart");

    const cover = Metrics.coverage(chosen).filter((c) => c.value);
    const alone = cover.filter((c) => c.orgs.length === 1).reduce((t, c) => t + c.value, 0);
    note("c-coverage", `${plural(alone, "pair")} (${percent(alone, k.pairs)}) ${alone === 1 ? "is" : "are"} covered by only one organisation.`);
    bars(chart("c-coverage"), cover.map((c) => ({ label: c.orgs.length === 1 ? `${c.orgs[0]} only` : listWords(c.orgs), value: c.value, title: `${plural(c.value, "pair")}, ${percent(c.value, k.pairs)}` })));

    const genes = Metrics.drugsPerGene(chosen);
    note("c-genes", `${genes[0].label} is linked to ${plural(genes[0].value, "medicine")}${genes.length > 1 && genes[1].value < genes[0].value ? ", more than any other gene" : ""}.`);
    bars(chart("c-genes"), genes.slice(0, 10).map((g) => ({ ...g, title: `See the medicines for ${g.label}`, onClick: () => { FILTERS.gene.value = g.label; showAll = false; goTo("pairs"); } })));

    const asks = Metrics.changesByOrg(chosen).filter((o) => o.total);
    const top = asks.map((o) => [o.org, ["dose", "drug", "other", "none"].sort((a, b) => o[b] - o[a])[0], o]);
    note("c-changes", `Most common: ${top.map(([org, kind, o]) => `${org} ${CHANGE[kind].toLowerCase()} (${percent(o[kind], o.total)})`).join(", ")}.`);
    chart("c-changes").replaceChildren(...asks.map((o) => {
      const inner = make("div", "");
      bars(inner, ["dose", "drug", "other", "none", "named"].filter((kind) => kind !== "named" || o.named)
        .map((kind) => ({ label: CHANGE[kind], value: o[kind], text: `${percent(o[kind], o.total)} (${o[kind]})`, title: `${o[kind]} of ${plural(o.total, "pair")}` })), o.total * 1.25);
      return make("div", o.org, make("h3", "", make("i", `dot ${o.org}`), ` ${o.org} `, make("small", "", plural(o.total, "pair"))), inner);
    }));

    const grades = Metrics.strengths(chosen);
    const graded = grades.reduce((t, g) => t + g.value, 0);
    $("c-strength").hidden = !graded;
    note("c-strength", `${grades[0].value} of ${plural(graded, "CPIC pair")} (${percent(grades[0].value, graded)}) ${grades[0].value === 1 ? "has" : "have"} a strong recommendation to change something.`);
    bars(chart("c-strength"), grades.map((g) => ({ label: g.label || "Not graded", value: g.value, title: `${percent(g.value, graded)} of CPIC pairs` })));

    const a = Metrics.agreement(data, chosen);
    $("c-agree").hidden = !a.total;
    note("c-agree", `They agree on ${a.both + a.neither} of ${plural(a.total, "genetic result")} (${percent(a.both + a.neither, a.total)}), across ${plural(a.pairs, "pair")} with guidance from both.`);
    bars(chart("c-agree"), [["Both ask for a change", a.both], ["Neither does", a.neither], ["Only CPIC does", a.cpicOnly], ["Only DPWG does", a.dpwgOnly]].map(([label, value]) => ({ label, value, title: `${percent(value, a.total)} of the results compared` })));
    const differ = [...new Map(a.different.map((r) => [`${r.gene}|${r.drug}`, r])).values()].sort((x, y) => x.drug.localeCompare(y.drug));
    $("differ").replaceChildren(...(differ.length ? [make("p", "", "They differ for at least one result on:"), make("ul", "", ...differ.map((r) => {
      const b = make("button", "", `${r.drug} (${r.gene})`);
      b.type = "button";
      b.addEventListener("click", () => openDetail(r.gene, r.drug));
      return make("li", "", b);
    }))] : []));
  }

  function sorted() {
    const by = $("sort").value;
    if (by === "drug") return [...chosen].sort((a, b) => a.drug.localeCompare(b.drug) || a.gene.localeCompare(b.gene));
    if (by === "orgs") return [...chosen].sort((a, b) => Metrics.covering(b).length - Metrics.covering(a).length);
    return chosen;
  }

  function drawPairs() {
    const rows = sorted();
    pairTable($("t-pairs"), showAll ? rows : rows.slice(0, FIRST_ROWS), { showGene: true });
    $("t-pairs").hidden = !rows.length;
    $("no-pairs").hidden = rows.length > 0;
    $("export").disabled = !rows.length;
    $("more").hidden = rows.length <= FIRST_ROWS;
    $("more").textContent = showAll ? `Show the first ${FIRST_ROWS} only` : `Show all ${number(rows.length)} rows`;
  }

  function exportRows() {
    const cell = (c) => (!c ? "Not covered" : !c.lines ? CHANGE.named : c.changes.map((x) => CHANGE[x]).join("; ") || CHANGE.none);
    const quote = (v) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
    const lines = [["gene", "drug", ...Metrics.ORGS, "CPIC strength for a change"],
      ...sorted().map((p) => [p.gene, p.drug, ...Metrics.ORGS.map((o) => cell(p.orgs[o])), (p.orgs.CPIC && p.orgs.CPIC.strength) || ""])];
    const link = make("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + lines.map((l) => l.map(quote).join(",")).join("\r\n") + "\r\n"], { type: "text/csv" }));
    link.download = "gene-drug-pairs.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  // ---------- By genetic result ----------
  function fillResults() {
    $("r-label").replaceChildren(...Metrics.resultsFor(data, $("r-gene").value).map((label) => new Option(label, label)));
  }
  function drawResults() {
    const gene = $("r-gene").value;
    const label = $("r-label").value;
    const rows = Metrics.drugsForResult(data, gene, label);
    const change = rows.filter(Metrics.asksForChange).length;
    $("r-answer").textContent = `${gene}, ${label}: ${plural(rows.length, "medicine")} with guidance, and ${number(change)} of them ask${change === 1 ? "s" : ""} for a change.`;
    pairTable($("t-results"), rows, { showGene: false, label });

    const alleles = Object.entries(data.alleles[gene] || {});
    const total = alleles.reduce((t, [, n]) => t + n, 0);
    $("c-alleles").hidden = !alleles.length;
    $("c-alleles").querySelector("h2").textContent = `Known versions of ${gene}`;
    const unclear = alleles.filter(([name]) => /^(Uncertain|Unknown)/.test(name)).reduce((t, [, n]) => t + n, 0);
    $("c-alleles").querySelector(".note").textContent = `${plural(total, "version")} (alleles) listed in the source, by what they do. The effect of ${unclear ? `${unclear} (${percent(unclear, total)}) is` : "none is"} still uncertain or unknown.`;
    bars($("c-alleles").querySelector(".chart"), alleles.map(([name, value]) => ({ label: name, value })));
    saveAddress();
  }

  // ---------- Guidance window ----------
  let current = null;

  /* Turn many combinations into short text. For guidance on two genes, results
     of the first gene that share the same results of the second are joined. */
  function describe(results, gene) {
    if (results.every((r) => r.length === 1)) return listWords(results.map(([[g, label]]) => (g === gene ? label : `${g} ${label}`)));
    const groups = new Map();
    for (const r of results) {
      const own = r.filter(([g]) => g === gene).map(([, l]) => l).join() || "Any result";
      const rest = r.filter(([g]) => g !== gene).map(([g, l]) => `${g} ${l}`).join(" and ");
      groups.set(own, [...(groups.get(own) || []), rest]);
    }
    const joined = new Map();
    for (const [own, rest] of groups) { const key = rest.sort().join("; or "); joined.set(key, [...(joined.get(key) || []), own]); }
    return [...joined].map(([rest, own]) => `${listWords(own)}${rest ? `, with ${rest}` : ""}`).join(". ");
  }

  function openDetail(gene, drug, label = "") {
    current = { gene, drug };
    const lines = Metrics.guidanceFor(data, gene, drug);
    const labels = Metrics.resultsFor({ lines }, gene);
    $("d-title").textContent = `${drug} and ${gene}`;
    $("d-label").replaceChildren(new Option("Every genetic result", ""), ...labels.map((l) => new Option(l, l)));
    $("d-label").value = labels.includes(label) ? label : "";
    $("d-label").parentElement.hidden = labels.length < 2;
    drawDetail();
    if (!$("detail").open) $("detail").showModal();
    $("detail").scrollTop = 0;
  }

  function drawDetail() {
    const { gene, drug } = current;
    const label = $("d-label").value;
    const pair = pairs.find((p) => p.gene === gene && p.drug === drug);
    const lines = Metrics.guidanceFor(data, gene, drug, label);
    $("d-sum").textContent = `Covered by ${listWords(Metrics.covering(pair))}. For education only.`;
    $("d-body").replaceChildren(...Metrics.covering(pair).flatMap((org) => {
      const docs = data.docs.map((d, i) => ({ ...d, i })).filter((d) => d.org === org && d.genes.includes(gene) && d.drugs.includes(drug));
      return docs.map((doc) => {
        const own = lines.filter((l) => l.doc === doc.i).sort((a, b) => (b.change.length > 0) - (a.change.length > 0));
        const link = make("a", "", "Read the source on ClinPGx");
        link.href = doc.url; link.target = "_blank"; link.rel = "noopener";
        const year = Math.max(0, ...doc.cites.map(([, , y]) => y || 0));
        const box = make("section", "", make("h3", "", make("i", `dot ${org}`), ` ${org}: ${doc.kind.toLowerCase()}`),
          make("p", "src", link, year ? `. Newest paper cited: ${year}.` : "."));
        if (!own.length) box.append(make("p", "quiet", label && Metrics.guidanceFor(data, gene, drug).some((l) => l.doc === doc.i)
          ? "Nothing recorded for this genetic result." : `This document names ${gene}, but the source records no separate guidance for it.`));
        for (const l of own) {
          const shown = label ? l.results.filter((r) => r.some(([g, x]) => g === gene && x === label)) : l.results;
          box.append(make("div", "rule",
            make("div", "", ...(l.change.length ? l.change.map((c) => make("span", `tag ${c}`, CHANGE[c])) : [make("span", "tag", CHANGE.none)]),
              l.strength ? make("span", "quiet", l.strength === "None made" ? "No recommendation grade" : `${l.strength} recommendation`) : null),
            make("p", "for", describe(shown, gene)),
            l.group ? make("p", "meta", `Applies to: ${l.group.replace(/^Affected subgroups?: /i, "")}`) : null,
            make("p", "words", l.text),
            l.why.length ? make("p", "meta", `Why: ${l.why.join(" ")}`) : null,
            l.scores.length ? make("p", "meta", `Activity scores covered: ${l.scores.join(", ")}`) : null));
        }
        return box;
      });
    }));
  }

  // ---------- Start ----------
  const geneNames = [...new Set(pairs.map((p) => p.gene))];
  for (const gene of geneNames) FILTERS.gene.add(new Option(gene, gene));
  for (const gene of geneNames) if (Metrics.resultsFor(data, gene).length) $("r-gene").add(new Option(gene, gene));
  $("r-gene").value = "CYP2C19";
  fillResults();
  const spell = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  $("a-date").textContent = spell(data.meta.date);
  $("a-commit").textContent = data.meta.commit;
  $("a-rows").textContent = number(data.meta.sourceRows);
  $("a-removed").textContent = number(data.meta.removedRows);
  $("a-lines").textContent = number(data.lines.length);

  $("filters").addEventListener("input", () => { showAll = false; update(); });
  $("filters").addEventListener("submit", (e) => e.preventDefault());
  $("reset").addEventListener("click", () => { for (const box of Object.values(FILTERS)) box.value = ""; showAll = false; update(); });
  $("sort").addEventListener("change", drawPairs);
  $("more").addEventListener("click", () => { showAll = !showAll; drawPairs(); });
  $("export").addEventListener("click", exportRows);
  $("r-gene").addEventListener("change", () => { fillResults(); drawResults(); });
  $("r-label").addEventListener("change", drawResults);
  $("d-label").addEventListener("change", drawDetail);
  $("d-close").addEventListener("click", () => $("detail").close());
  $("detail").addEventListener("click", (e) => { if (e.target === $("detail")) $("detail").close(); });
  window.addEventListener("hashchange", readAddress);

  // Follow the computer's setting until the button is used.
  let dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  try { const saved = localStorage.getItem("theme"); if (saved) dark = saved === "dark"; } catch { /* storage can be blocked */ }
  function paint() {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    $("theme").textContent = dark ? "Light mode" : "Dark mode";
  }
  $("theme").addEventListener("click", () => { dark = !dark; paint(); try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch { /* not saved */ } });
  paint();
  readAddress();
})();
