#!/usr/bin/env python3
"""Work out the right answers a second way: with SQL, from the original source.

    python tests/make_expected.py pharmcat

It shares no code with build_data.py or metrics.js, so a mistake in one
of them should show up as a difference. It writes tests/expected.json.
"""
import json
import sqlite3
import sys
from pathlib import Path

base = Path(sys.argv[1]) / "src/main/resources/org/pharmgkb/pharmcat"
db = sqlite3.connect(":memory:")
db.executescript("""
    CREATE TABLE doc_gene (doc INT, org TEXT, gene TEXT);
    CREATE TABLE doc_drug (doc INT, drug TEXT);
    CREATE TABLE rec (rec INT, doc INT, strength TEXT, dose INT, alt INT, other INT);
    CREATE TABLE rec_drug (rec INT, drug TEXT);
    CREATE TABLE rec_gene (rec INT, option INT, gene TEXT, value TEXT, genes INT);
    CREATE TABLE score (gene TEXT, value TEXT, name TEXT);
""")
for path in (base / "phenotype").glob("*.json"):
    data = json.loads(path.read_text(encoding="utf-8"))
    pairs = {(data["gene"], d["activityScore"], d["generesult"]) for d in data.get("diplotypes") or [] if d.get("activityScore")}
    db.executemany("INSERT INTO score VALUES (?,?,?)", pairs)
rec = 0
source = json.loads((base / "reporter/prescribing_guidance.json").read_text(encoding="utf-8"))["guidelines"]
for doc, entry in enumerate(source):
    info = entry["guideline"]
    db.executemany("INSERT INTO doc_gene VALUES (?,?,?)", [(doc, info["source"], g["symbol"]) for g in info["relatedGenes"]])
    db.executemany("INSERT INTO doc_drug VALUES (?,?)", [(doc, c["name"]) for c in info["relatedChemicals"]])
    for r in entry["recommendations"] or []:
        rec += 1
        db.execute("INSERT INTO rec VALUES (?,?,?,?,?,?)", (rec, doc, (r["classification"] or {}).get("term"),
                   r["dosingInformation"], r["alternateDrugAvailable"], r["otherPrescribingGuidance"]))
        db.executemany("INSERT INTO rec_drug VALUES (?,?)", [(rec, c["name"]) for c in r["relatedChemicals"] or info["relatedChemicals"]])
        for option, key in enumerate(r["lookupKey"]):
            db.executemany("INSERT INTO rec_gene VALUES (?,?,?,?,?)",
                           [(rec, option, g, v if isinstance(v, str) else json.dumps(v), len(key)) for g, v in key.items()])

rows_all = db.execute("SELECT COUNT(*) FROM rec").fetchone()[0]
messages = db.execute("SELECT COUNT(DISTINCT rec) FROM rec_gene WHERE value = 'xN combinations'").fetchone()[0]
db.executescript("""
    DELETE FROM rec WHERE rec IN (SELECT rec FROM rec_gene WHERE value = 'xN combinations');
    CREATE TABLE cover AS SELECT DISTINCT gene, drug, org FROM doc_gene JOIN doc_drug USING (doc);
    CREATE TABLE asked AS
        SELECT DISTINCT rg.gene, rd.drug, dg.org, r.rec, r.strength, r.dose, r.alt, r.other
        FROM rec r JOIN rec_gene rg USING (rec) JOIN rec_drug rd USING (rec)
        JOIN doc_gene dg ON dg.doc = r.doc AND dg.gene = rg.gene;
    CREATE TABLE cell AS
        SELECT c.gene, c.drug, c.org, COUNT(a.rec) AS lines, COALESCE(MAX(dose),0) AS dose, COALESCE(MAX(alt),0) AS alt,
               COALESCE(MAX(other),0) AS other,
               MIN(CASE WHEN dose + alt + other > 0 THEN CASE strength WHEN 'Strong' THEN 1 WHEN 'Moderate' THEN 2 WHEN 'Optional' THEN 3 END END) AS grade
        FROM cover c LEFT JOIN asked a USING (gene, drug, org) GROUP BY 1, 2, 3;
    CREATE TABLE named AS
        SELECT rg.rec, rg.gene, rg.genes, COALESCE(s.name, CASE rg.value WHEN 'n/a' THEN 'Indeterminate' ELSE rg.value END) AS result
        FROM rec_gene rg LEFT JOIN score s ON s.gene = rg.gene AND s.value = rg.value;
""")


def rows(sql, *values):
    return [list(r) for r in db.execute(sql, values)]


genes = [r[0] for r in rows("SELECT DISTINCT gene FROM cover ORDER BY 1")]
cases = []
for gene in [""] + genes:
    for org in ["", "CPIC", "DPWG", "FDA"]:
        for change in ["", "dose", "drug", "other", "none"]:
            for strength in ["", "Strong", "Moderate", "Optional"]:
                if gene and change and strength:
                    continue
                test = {"": "1=1", "dose": "dose", "drug": "alt", "other": "other", "none": "lines > 0 AND dose + alt + other = 0"}[change]
                where = f"EXISTS (SELECT 1 FROM cell x WHERE x.gene = c.gene AND x.drug = c.drug AND (? = '' OR x.org = ?) AND {test})"
                values = [org, org]
                if gene:
                    where += " AND c.gene = ?"
                    values.append(gene)
                if strength:
                    where += " AND EXISTS (SELECT 1 FROM cell y WHERE y.gene = c.gene AND y.drug = c.drug AND y.org = 'CPIC' AND y.grade = ?)"
                    values.append(["Strong", "Moderate", "Optional"].index(strength) + 1)
                found = rows(f"""SELECT COUNT(*), COUNT(DISTINCT gene), COUNT(DISTINCT drug), COALESCE(SUM(change), 0), COALESCE(SUM(orgs = 3), 0) FROM
                    (SELECT gene, drug, MAX(dose + alt + other > 0) AS change, COUNT(*) AS orgs FROM cell c WHERE {where} GROUP BY gene, drug)""", *values)[0]
                cases.append({"filter": {"gene": gene, "org": org, "change": change, "strength": strength}, "kpis": found})

single = """SELECT a.gene, a.drug, n.result, MAX(a.org = 'CPIC') AS c, MAX(a.org = 'DPWG') AS d,
        MAX(CASE WHEN a.org = 'CPIC' THEN dose + alt + other > 0 END) AS cc, MAX(CASE WHEN a.org = 'DPWG' THEN dose + alt + other > 0 END) AS dd
    FROM asked a JOIN named n ON n.rec = a.rec AND n.gene = a.gene
    WHERE n.genes = 1 AND a.org <> 'FDA' AND n.result NOT IN ('No Result', 'Any Result', 'Indeterminate') AND n.result NOT LIKE '%No Result%'
    GROUP BY 1, 2, 3 HAVING c AND d"""
expected = {
    "sourceRows": rows_all, "removedRows": messages,
    "cells": rows("SELECT gene, drug, org, lines > 0, dose, alt, other, COALESCE(grade, 0) FROM cell ORDER BY 1, 2, 3"),
    "coverage": dict(rows("SELECT orgs, COUNT(*) FROM (SELECT GROUP_CONCAT(org, ' ') AS orgs FROM (SELECT * FROM cover ORDER BY org) GROUP BY gene, drug) GROUP BY 1")),
    "drugsPerGene": dict(rows("SELECT gene, COUNT(DISTINCT drug) FROM cover GROUP BY 1")),
    "agreement": rows(f"SELECT COUNT(*), SUM(cc AND dd), SUM(NOT cc AND NOT dd), SUM(cc AND NOT dd), SUM(NOT cc AND dd) FROM ({single})")[0],
    "medicinesPerResult": rows("SELECT n.gene, n.result, COUNT(DISTINCT a.drug), COUNT(DISTINCT CASE WHEN dose + alt + other > 0 THEN a.drug END) "
                               "FROM asked a JOIN named n ON n.rec = a.rec AND n.gene = a.gene "
                               "WHERE n.result NOT LIKE '{%' AND n.result NOT IN ('No Result', 'Any Result', '1511 and 1502') GROUP BY 1, 2"),
    "cases": cases,
}
(Path(__file__).parent / "expected.json").write_text(json.dumps(expected, separators=(",", ":")), encoding="utf-8")
print(len(expected["cells"]), "cells,", len(cases), "filter choices,", len(expected["medicinesPerResult"]), "genetic results")
