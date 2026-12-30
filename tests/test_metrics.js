/*
 * Compares the dashboard's counting with answers worked out by SQL from the
 * original source. Run from the project folder (needs Node.js):
 *     node tests/test_metrics.js
 */
const assert = require("node:assert/strict");
const data = require("../data/pgx_data.js");
const M = require("../assets/metrics.js");
const expected = require("./expected.json");

const pairs = M.buildPairs(data);
let passed = 0;
let failed = 0;
function test(name, check) {
  try { check(); passed += 1; console.log("PASS", name); }
  catch (error) { failed += 1; console.log("FAIL", name, "\n    ", error.message.slice(0, 600)); }
}

test("Every pair of gene and medicine appears once", () =>
  assert.equal(new Set(pairs.map((p) => `${p.gene}|${p.drug}`)).size, pairs.length));
test("Source rows and removed software messages match the source", () =>
  assert.deepEqual([data.meta.sourceRows, data.meta.removedRows], [expected.sourceRows, expected.removedRows]));
test("No software message or HTML is left in the guidance", () => {
  for (const line of data.lines) {
    assert.ok(line.text.length > 0);
    assert.doesNotMatch(line.text, /xN is not a valid input|<\/?[a-z]+[^>]*>|&[a-z]+;/);
  }
});
test("Every piece of guidance has a document, a medicine and a genetic result", () => {
  for (const line of data.lines) assert.ok(data.docs[line.doc] && line.drugs.length && line.results.length);
});
test("Every document has a ClinPGx link", () => assert.ok(data.docs.every((d) => /^https:\/\/www\.clinpgx\.org\//.test(d.url))));

test(`What each organisation asks for matches SQL in all ${expected.cells.length} cells`, () => {
  const ours = pairs.flatMap((p) => M.covering(p).map((org) => {
    const c = p.orgs[org];
    return [p.gene, p.drug, org, c.lines ? 1 : 0, ...M.CHANGES.map((x) => (c.changes.includes(x) ? 1 : 0)), M.STRENGTHS.indexOf(c.strength) + 1];
  }));
  const order = (rows) => rows.map((r) => r.join("|")).sort();
  assert.deepEqual(order(ours), order(expected.cells));
});
test(`Key figures match SQL for ${expected.cases.length} filter choices`, () => {
  for (const c of expected.cases) {
    const k = M.kpis(M.filterPairs(pairs, c.filter));
    assert.deepEqual([k.pairs, k.genes, k.drugs, k.change, k.allThree], c.kpis, JSON.stringify(c.filter));
  }
});
test("Coverage by organisation matches SQL", () =>
  assert.deepEqual(Object.fromEntries(M.coverage(pairs).map((c) => [c.orgs.join(" "), c.value])), { ...expected.coverage }));
test("Medicines for each gene match SQL", () =>
  assert.deepEqual(Object.fromEntries(M.drugsPerGene(pairs).map((g) => [g.label, g.value]).sort()), Object.fromEntries(Object.entries(expected.drugsPerGene).sort())));
test("CPIC and DPWG agreement matches SQL", () => {
  const a = M.agreement(data, pairs);
  assert.deepEqual([a.total, a.both, a.neither, a.cpicOnly, a.dpwgOnly], expected.agreement);
});
test(`Medicines for each genetic result match SQL (${expected.medicinesPerResult.length} results)`, () => {
  for (const [gene, label, all, change] of expected.medicinesPerResult) {
    const rows = M.drugsForResult(data, gene, label);
    assert.deepEqual([rows.length, rows.filter(M.asksForChange).length], [all, change], `${gene} ${label}`);
  }
});

test("Known examples read correctly", () => {
  const texts = (gene, drug, label) => M.guidanceFor(data, gene, drug, label).filter((l) => data.docs[l.doc].org === "CPIC");
  const abacavir = texts("HLA-B", "abacavir", "*57:01 positive");
  assert.ok(abacavir.length && abacavir.every((l) => l.strength === "Strong" && l.change.includes("drug")));
  assert.ok(texts("HLA-B", "abacavir", "*57:01 negative").every((l) => !l.change.length));
  assert.ok(texts("CYP2D6", "codeine", "Ultrarapid Metabolizer").every((l) => /Avoid codeine/.test(l.text)));
});
test("Search looks at genes and medicines, in any case", () => {
  assert.ok(M.filterPairs(pairs, { search: "WARFARIN" }).every((p) => p.drug === "warfarin"));
  assert.equal(M.filterPairs(pairs, { search: "cyp2d6" }).length, expected.drugsPerGene.CYP2D6);
  assert.equal(M.filterPairs(pairs, { search: "zzz" }).length, 0);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
