#!/usr/bin/env python3
"""Build the dashboard's data from the public PharmCAT repository.

    git clone https://github.com/PharmGKB/PharmCAT pharmcat
    git -C pharmcat checkout 5cef39c
    python scripts/build_data.py pharmcat

Needs Python 3.9 or later and git. Nothing to install.
It writes data/pgx_data.js (read by the page) and data/pairs.csv.
"""
import collections
import csv
import html
import json
import re
import subprocess
import sys
from pathlib import Path

ORGS = ["CPIC", "DPWG", "FDA"]
FLAGS = {"dosingInformation": "dose", "alternateDrugAvailable": "drug", "otherPrescribingGuidance": "other"}
# Lines that tell software users how to type a result. They are not guidance.
SOFTWARE_ONLY = "xN combinations"
# Short names used in the source, written out in full.
SHORT_NAMES = {
    "CVI ACS PCI": "Heart conditions: acute coronary syndrome or stent (PCI)",
    "CVI non-ACS non-PCI": "Heart conditions: no acute coronary syndrome or stent",
    "NVI": "Stroke and other neurovascular conditions",
    "child >40kg_adult": "Adults, and children over 40 kg",
    "PHT": "phenytoin", "CBZ": "carbamazepine", "OXC": "oxcarbazepine",
}
RESOURCES = "src/main/resources/org/pharmgkb/pharmcat"


def plain_text(markup):
    """Turn the source's HTML into plain text. The words are not changed."""
    text = re.sub(r"<(br|/p|/li|/div|/tr|/td|/th)[^>]*>", " ", markup or "")
    text = html.unescape(re.sub(r"<[^>]+>", "", text))
    return re.sub(r"\s+", " ", text).strip()


def group_name(population):
    if population in (None, "general"):
        return ""
    if population in SHORT_NAMES:
        return SHORT_NAMES[population]
    text = re.sub(r"^(PHT|CBZ|OXC)\b", lambda m: SHORT_NAMES[m.group()], population)
    text = re.sub(r">(?=\d)", "over ", text).replace("-no", ", no")
    return re.sub(r"(\d) ?mos\b", r"\1 months", text)


def drugs_of(item):
    return [c["name"] for c in item.get("relatedChemicals") or []]


def load_phenotypes(folder):
    """Allele functions for each gene, and which phenotype each activity score means."""
    genes, scores = {}, {}
    for path in sorted(folder.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        alleles = collections.Counter(a.get("functionValue") or "Not assigned" for a in data.get("namedAlleles") or [])
        genes[data["gene"]] = dict(alleles.most_common())
        for d in data.get("diplotypes") or []:
            if d.get("activityScore"):
                scores.setdefault(data["gene"], {})[d["activityScore"]] = d["generesult"]
    return genes, scores


def result_label(gene, value, scores):
    """A readable name for a genetic result: (label, activity score or None)."""
    if isinstance(value, dict):  # counts of each allele, such as {"*1": 1, "*28": 1}
        parts = []
        for allele, copies in value.items():
            if allele == "No Result":
                return "No result", None
            if allele.startswith("rs"):
                allele = {"rs1799963 Prothrombin 20210A": "A"}.get(allele) or re.search(r"\((\w)\)", allele).group(1)
            parts += [allele] * int(copies)
        return "/".join(parts), None
    if value in ("No Result", "Any Result"):
        return value.capitalize(), None
    if gene in scores and re.fullmatch(r"≥?[\d.]+|n/a", value):
        if value == "n/a":
            return "Indeterminate", None
        return scores[gene][value], value
    return {"1511 and 1502": "*15:11 and *15:02"}.get(value, value), None


def build(checkout):
    resources = checkout / RESOURCES
    entries = json.loads((resources / "reporter/prescribing_guidance.json").read_text(encoding="utf-8"))["guidelines"]
    alleles, scores = load_phenotypes(resources / "phenotype")

    documents, lines, source_rows, removed = [], [], 0, 0
    for entry in entries:
        info = entry["guideline"]
        number = len(documents)
        name = info["name"]
        documents.append({
            "id": info["id"],
            "org": info["source"],
            "kind": {"CPIC": "Clinical guideline", "DPWG": "Clinical guideline"}.get(info["source"]) or
                    ("Drug label" if "Drug Label" in name else "Association table"),
            "url": entry.get("url"),
            "genes": [g["symbol"] for g in info["relatedGenes"]],
            "drugs": drugs_of(info),
            "cites": [[c.get("pmid"), c.get("title"), c.get("year")] for c in entry.get("citations") or [] if c.get("title")],
        })
        # The source repeats the same sentence for every activity score and drug.
        # Put identical guidance together, and list the results it applies to.
        grouped = {}
        for row in entry.get("recommendations") or []:
            source_rows += 1
            if any(SOFTWARE_ONLY in key.values() for key in row["lookupKey"]):
                removed += 1
                continue
            strength = (row.get("classification") or {}).get("term")
            line = (
                plain_text(row["text"]["html"]),
                {None: "", "N/A": "", "No recommendation": "None made"}.get(strength, strength),
                group_name(row["population"]),
                tuple(short for flag, short in FLAGS.items() if row[flag]),
                tuple(dict.fromkeys(plain_text(i) for i in row["implications"] or [])),
                tuple(drugs_of(row) or drugs_of(info)),
            )
            for key in row["lookupKey"]:
                result = tuple((g, *result_label(g, v, scores)) for g, v in key.items())
                grouped.setdefault(line, {})[result] = None
        for (text, strength, population, change, why, drugs), results in grouped.items():
            combined = {}  # results that differ only in activity score become one
            for result in results:
                names = tuple((g, label) for g, label, _ in result)
                combined.setdefault(names, set()).update((g, s) for g, _, s in result if s)
            lines.append({
                "doc": number, "text": text, "strength": strength, "group": population,
                "change": list(change), "why": list(why), "drugs": list(drugs),
                "results": [[list(pair) for pair in names] for names in combined],
                "scores": sorted({f"{g} {s}" for found in combined.values() for g, s in found}),
            })

    commit = subprocess.run(["git", "-C", str(checkout), "log", "-1", "--format=%h|%cs"],
                            capture_output=True, text=True, check=True).stdout.strip().split("|")
    return {
        "meta": {"commit": commit[0][:7], "date": commit[1], "sourceRows": source_rows, "removedRows": removed},
        "docs": documents, "lines": lines, "alleles": alleles,
    }


def save_csv(data, path):
    """The same pair table as the page, for use in Excel."""
    pairs = {}
    for doc in data["docs"]:
        for gene in doc["genes"]:
            for drug in doc["drugs"]:
                pairs.setdefault((gene, drug), {}).setdefault(doc["org"], set())
    for line in data["lines"]:
        org = data["docs"][line["doc"]]["org"]
        for gene in {g for result in line["results"] for g, _ in result}:
            for drug in line["drugs"]:
                if (gene, drug) in pairs:
                    pairs[gene, drug][org].update(line["change"] or ["none"])
    names = {"dose": "Dose", "drug": "Another medicine", "other": "Other advice"}

    def cell(found):
        if found is None:
            return "Not covered"
        return "; ".join(v for k, v in names.items() if k in found) or ("No change flagged" if found else "Gene named only")

    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["gene", "drug"] + ORGS)
        for (gene, drug), found in sorted(pairs.items(), key=lambda p: (p[0][0], p[0][1].lower())):
            writer.writerow([gene, drug] + [cell(found.get(org)) for org in ORGS])
    return len(pairs)


if __name__ == "__main__":
    if len(sys.argv) != 2 or not (Path(sys.argv[1]) / RESOURCES).is_dir():
        sys.exit("Give the PharmCAT folder, for example: python scripts/build_data.py pharmcat")
    result = build(Path(sys.argv[1]))
    out = Path(__file__).resolve().parent.parent / "data"
    out.mkdir(exist_ok=True)
    body = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
    (out / "pgx_data.js").write_text(
        "// Made by scripts/build_data.py. Do not edit by hand.\nconst PGX_DATA = " + body +
        ';\nif (typeof module !== "undefined") module.exports = PGX_DATA;\n', encoding="utf-8", newline="\n")
    count = save_csv(result, out / "pairs.csv")
    print(f"{len(result['docs'])} documents, {count} gene-drug pairs, {result['meta']['sourceRows']} source rows "
          f"({result['meta']['removedRows']} software messages removed), {len(result['lines'])} separate pieces of guidance")
