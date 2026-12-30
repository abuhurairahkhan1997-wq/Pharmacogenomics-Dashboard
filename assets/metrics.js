/*
 * metrics.js: all the counting. Nothing here touches the web page,
 * so the same code can be tested on its own (see tests/test_metrics.js).
 */
(function (root) {
  "use strict";

  const ORGS = ["CPIC", "DPWG", "FDA"];
  const CHANGES = ["dose", "drug", "other"];
  const STRENGTHS = ["Strong", "Moderate", "Optional"];
  const UNKNOWN = ["Indeterminate", "No result", "Any result"];

  /* One row for each gene and drug, however many documents mention them.
     For each organisation: null = not covered, otherwise
     { changes, lines, strength }. "lines" are the pieces of guidance whose
     genetic result uses this gene. If it is 0, the gene is only named. */
  function buildPairs(data) {
    const pairs = new Map();
    const id = (gene, drug) => `${gene}|${drug}`;
    for (const doc of data.docs)
      for (const gene of doc.genes)
        for (const drug of doc.drugs) {
          if (!pairs.has(id(gene, drug))) pairs.set(id(gene, drug), { gene, drug, orgs: { CPIC: null, DPWG: null, FDA: null }, docs: 0 });
          const pair = pairs.get(id(gene, drug));
          pair.docs += 1;
          pair.orgs[doc.org] = pair.orgs[doc.org] || { changes: [], lines: 0, strength: "" };
        }
    for (const line of data.lines) {
      const org = data.docs[line.doc].org;
      const genes = new Set(line.results.flat().map(([gene]) => gene));
      for (const gene of genes)
        for (const drug of line.drugs) {
          const cell = pairs.has(id(gene, drug)) && pairs.get(id(gene, drug)).orgs[org];
          if (!cell) continue;
          cell.lines += 1;
          for (const change of line.change) if (!cell.changes.includes(change)) cell.changes.push(change);
          // Keep the strongest grade given to guidance that asks for a change.
          if (line.change.length && STRENGTHS.includes(line.strength) &&
              (!cell.strength || STRENGTHS.indexOf(line.strength) < STRENGTHS.indexOf(cell.strength)))
            cell.strength = line.strength;
        }
    }
    for (const pair of pairs.values())
      for (const org of ORGS) if (pair.orgs[org]) pair.orgs[org].changes.sort((a, b) => CHANGES.indexOf(a) - CHANGES.indexOf(b));
    return [...pairs.values()].sort((a, b) => a.gene.localeCompare(b.gene, "en", { numeric: true }) || a.drug.localeCompare(b.drug));
  }

  const covering = (pair) => ORGS.filter((org) => pair.orgs[org]);
  const asksForChange = (pair) => covering(pair).some((org) => pair.orgs[org].changes.length);

  /* An empty filter means "all". */
  function filterPairs(pairs, f) {
    const search = (f.search || "").trim().toLowerCase();
    return pairs.filter((p) => {
      const cells = (f.org ? [p.orgs[f.org]] : ORGS.map((o) => p.orgs[o])).filter(Boolean);
      return cells.length > 0 &&
        (!search || p.gene.toLowerCase().includes(search) || p.drug.toLowerCase().includes(search)) &&
        (!f.gene || p.gene === f.gene) &&
        (!f.strength || (p.orgs.CPIC && p.orgs.CPIC.strength === f.strength)) &&
        (!f.change || cells.some((c) => (f.change === "none" ? c.lines > 0 && !c.changes.length : c.changes.includes(f.change))));
    });
  }

  function kpis(pairs) {
    return {
      pairs: pairs.length,
      genes: new Set(pairs.map((p) => p.gene)).size,
      drugs: new Set(pairs.map((p) => p.drug)).size,
      change: pairs.filter(asksForChange).length,
      allThree: pairs.filter((p) => covering(p).length === 3).length,
    };
  }

  /* How many pairs each combination of organisations covers. */
  function coverage(pairs) {
    const order = ["CPIC DPWG FDA", "CPIC DPWG", "CPIC FDA", "DPWG FDA", "CPIC", "DPWG", "FDA"];
    const counts = Object.fromEntries(order.map((k) => [k, 0]));
    for (const p of pairs) counts[covering(p).join(" ")] += 1;
    return order.map((key) => ({ orgs: key.split(" "), value: counts[key] }));
  }

  function drugsPerGene(pairs) {
    const drugs = new Map();
    for (const p of pairs) drugs.set(p.gene, (drugs.get(p.gene) || new Set()).add(p.drug));
    return [...drugs].map(([label, set]) => ({ label, value: set.size }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  }

  /* For each organisation: of the pairs it covers, how many ask for each change.
     One pair can ask for more than one, so the rows can add up to more than the total. */
  function changesByOrg(pairs) {
    return ORGS.map((org) => {
      const cells = pairs.map((p) => p.orgs[org]).filter(Boolean);
      const count = (test) => cells.filter(test).length;
      return {
        org, total: cells.length,
        dose: count((c) => c.changes.includes("dose")),
        drug: count((c) => c.changes.includes("drug")),
        other: count((c) => c.changes.includes("other")),
        none: count((c) => c.lines > 0 && !c.changes.length),
        named: count((c) => c.lines === 0),
      };
    });
  }

  /* CPIC pairs by the strongest grade given to guidance that asks for a change. */
  function strengths(pairs) {
    const cells = pairs.map((p) => p.orgs.CPIC).filter((c) => c && c.lines);
    return [...STRENGTHS, ""].map((label) => ({ label, value: cells.filter((c) => c.strength === label).length }));
  }

  /* Where CPIC and DPWG both give guidance for the same gene, drug and genetic
     result, do both ask for a change? Guidance that needs two genes is left out. */
  function agreement(data, pairs) {
    const wanted = new Set(pairs.map((p) => `${p.gene}|${p.drug}`));
    const seen = new Map();
    for (const line of data.lines) {
      const org = data.docs[line.doc].org;
      if (org === "FDA") continue;
      for (const result of line.results) {
        if (result.length !== 1 || UNKNOWN.includes(result[0][1])) continue;
        const [gene, label] = result[0];
        for (const drug of line.drugs) {
          if (!wanted.has(`${gene}|${drug}`)) continue;
          const key = `${gene}|${drug}|${label}`;
          if (!seen.has(key)) seen.set(key, { gene, drug, result: label });
          const row = seen.get(key);
          row[org] = Boolean(row[org]) || line.change.length > 0;
        }
      }
    }
    const rows = [...seen.values()].filter((r) => "CPIC" in r && "DPWG" in r);
    const count = (cpic, dpwg) => rows.filter((r) => r.CPIC === cpic && r.DPWG === dpwg).length;
    return {
      total: rows.length, pairs: new Set(rows.map((r) => `${r.gene}|${r.drug}`)).size,
      both: count(true, true), neither: count(false, false), cpicOnly: count(true, false), dpwgOnly: count(false, true),
      different: rows.filter((r) => r.CPIC !== r.DPWG),
    };
  }

  /* The genetic results that have guidance for a gene, in a sensible order. */
  function resultsFor(data, gene) {
    const order = ["poor", "intermediate", "decreased", "normal", "rapid", "increased", "ultrarapid"];
    const found = new Set();
    for (const line of data.lines) for (const result of line.results) for (const [g, label] of result)
      if (g === gene && !["No result", "Any result"].includes(label)) found.add(label);
    const rank = (label) => {
      if (label === "Indeterminate") return 99;
      const word = label.toLowerCase().replace(/likely |possible /, "").split(" ")[0];
      const place = order.indexOf(word);
      return (place < 0 ? 50 : place) + (/^(Likely|Possible)/.test(label) ? 0.5 : 0);
    };
    return [...found].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }

  /* Every drug with guidance for one genetic result. */
  function drugsForResult(data, gene, label) {
    const drugs = new Map();
    for (const line of data.lines) {
      const hits = line.results.filter((result) => result.some(([g, l]) => g === gene && l === label));
      if (!hits.length) continue;
      const org = data.docs[line.doc].org;
      for (const drug of line.drugs) {
        if (!drugs.has(drug)) drugs.set(drug, { gene, drug, orgs: { CPIC: null, DPWG: null, FDA: null }, also: new Set() });
        const row = drugs.get(drug);
        row.orgs[org] = row.orgs[org] || { changes: [], lines: 0, strength: "" };
        row.orgs[org].lines += 1;
        for (const change of CHANGES) if (line.change.includes(change) && !row.orgs[org].changes.includes(change)) row.orgs[org].changes.push(change);
        for (const [g] of hits.flat()) if (g !== gene) row.also.add(g);
      }
    }
    return [...drugs.values()].sort((a, b) => a.drug.localeCompare(b.drug));
  }

  /* The guidance for one gene and drug, and one genetic result if given. */
  function guidanceFor(data, gene, drug, label) {
    return data.lines.filter((line) => line.drugs.includes(drug) &&
      line.results.some((result) => result.some(([g, l]) => g === gene && (!label || l === label))));
  }

  const api = { ORGS, CHANGES, STRENGTHS, buildPairs, covering, asksForChange, filterPairs, kpis, coverage, drugsPerGene,
    changesByOrg, strengths, agreement, resultsFor, drugsForResult, guidanceFor };
  if (typeof module !== "undefined") module.exports = api;
  else root.Metrics = api;
})(typeof window !== "undefined" ? window : globalThis);
