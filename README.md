# Pharmacogenomics Dashboard: genes and medicines

Some medicines work differently depending on a person's genes. This dashboard shows which medicines have guidance about that, and what three organisations (CPIC, DPWG and the FDA) ask for.

**Live dashboard:** https://pathan-pharmacogenomics-dashboard.netlify.app/

**Backup link:** https://abuhurairahkhan1997-wq.github.io/Pharmacogenomics-Dashboard/

**For education only. It is not medical advice.**

![The dashboard on a computer](docs/dashboard_desktop.png)

## What it shows

- **Overview:** who gives guidance, which genes matter most, what is asked for, how strongly, and whether CPIC and DPWG agree.
- **Genes and medicines:** a searchable table of 255 pairs. Select a medicine to read the guidance and open its source.
- **By genetic result:** choose a result, such as CYP2C19 Poor Metabolizer, and see every medicine with guidance for it.
- **About the data:** how things are counted, the limits and the licence.

## Main findings (data from 18 December 2026)

1. There are **255 gene and medicine pairs**, covering 203 medicines and 32 genes.
2. **160 pairs (63%) are covered by only one organisation.** Only 41 are covered by all three.
3. **CYP2D6** is linked to 65 medicines, more than any other gene.
4. **64 of the 108 CPIC pairs with guidance** (59%) have a strong recommendation to change something.
5. For the same genetic result, CPIC and DPWG agree on whether to change something in **77 of 112 cases (69%)**.

## Open it

Double-click `index.html`. It needs no server, installation or internet connection.

## Rebuild the data and run the tests

You need Git, Python 3 and Node.js.

```
git clone https://github.com/PharmGKB/PharmCAT.git pharmcat
git -C pharmcat checkout 5cef39c
python scripts/build_data.py pharmcat
python tests/make_expected.py pharmcat
node tests/test_metrics.js
```

The browser test also needs Playwright:

```
pip install playwright
playwright install chromium
python tests/browser_test.py
```

## Files

| File or folder | What it is |
|---|---|
| `index.html`, `assets/` | The page, its styles and its code. `metrics.js` does all the counting. |
| `data/pgx_data.js` | The data the page reads |
| `data/pairs.csv` | The 255 pairs as a table |
| `scripts/build_data.py` | Builds both data files from the source |
| `tests/` | Calculation and browser tests |
| `docs/` | Case study, improvements, test report, guides and AI log |

## Data and licence

The guidance comes from CPIC, DPWG and FDA annotations by [ClinPGx (PharmGKB)](https://www.clinpgx.org/), taken from the [PharmCAT](https://github.com/PharmGKB/PharmCAT) repository. The data files here are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [LICENCES.md](LICENCES.md).

No patient data is used.

## Author

**Pathan Abu Hurairah Rahman**, MSc Bioinformatics, University of Liverpool. Built for the SkillVersed Data Analytics with Gen AI programme, with help from AI assistants. See [docs/ai_prompt_log.md](docs/ai_prompt_log.md).
