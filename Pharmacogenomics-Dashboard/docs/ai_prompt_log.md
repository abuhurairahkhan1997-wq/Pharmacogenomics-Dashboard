# AI prompt log

AI assistants helped choose, build and check this project. This log says what they did, what went wrong and what was checked.

| Session (30 December 2026) | What was asked | What the AI did |
|---|---|---|
| 1. Topic | Search the MSc Bioinformatics folder, suggest project ideas, then stop and wait | Suggested nine ideas and checked their data licences. The author chose pharmacogenomics |
| 2. First version | Build the dashboard | Built `pgx-dashboard`, with charts, filters and documents |
| 3. This version | Audit it, improve it to the standard of the author's Retail dashboard, test it and document it. "Never fabricate observations." "Do not publish or deploy the dashboard externally without my permission." | Found the problems in `audit_and_improvements.md`, then wrote a new data script, page, tests and documents |

The AI tool was Claude (Anthropic). Prompts are shortened here.

## AI mistakes, and how they were found

| Mistake | How it was found | Fix |
|---|---|---|
| First version: 391 "pairs" counted some pairs two or three times | Counting unique pairs in the source | Each pair is counted once: 255 |
| First version: "Strong" included "use the standard dose" | Reading the rows behind each grade | Only guidance that asks for a change is counted |
| First version: guidance shown under the wrong gene | Checking that each row names the gene it is shown under | Rows are linked only to genes they name |
| This version: some CYP2C9 names were treated as scores | Looking at the results list | Only real scores are matched to names |
| This version: a browser test opened dihydrocodeine instead of codeine | The test failed | The test now asks for the exact medicine |
| This version: two browser tests looked before the page had changed | The tests failed | The tests now wait for the page |

## My own checks

To be completed by Pathan Abu Hurairah Rahman. Tick only what you have done.

- [ ] I opened the dashboard and used every filter and page.
- [ ] I read the code in `assets/metrics.js` and can explain how pairs are counted.
- [ ] I compared three pairs with the source links on ClinPGx.
- [ ] I read the case study and agree with it.
