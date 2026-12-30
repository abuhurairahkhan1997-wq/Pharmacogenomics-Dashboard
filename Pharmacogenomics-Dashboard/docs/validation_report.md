# Test report

Tested on 30 December 2026 on Linux with Chromium. **PASS** means it was run and passed. **UNVERIFIED** means it was not tested.

## Calculation tests: 13 of 13 pass

The answers are worked out separately, by SQL reading the original source (`tests/make_expected.py`). It shares no code with the dashboard.

| # | Check | Result |
|---|---|---|
| 1 | Each gene and medicine pair appears once (255) | PASS |
| 2 | 3,861 source rows, 58 software messages removed | PASS |
| 3 | No software message or HTML left in the guidance | PASS |
| 4 | All guidance has a document, medicine and genetic result | PASS |
| 5 | Every document has a ClinPGx link | PASS |
| 6 | What each organisation asks for, and CPIC strength (391 cells) | PASS |
| 7 | Key figures for 1,104 filter choices | PASS |
| 8 | Coverage by organisation | PASS |
| 9 | Medicines for each gene | PASS |
| 10 | CPIC and DPWG agreement | PASS |
| 11 | Medicines for each of 84 genetic results | PASS |
| 12 | Known examples: abacavir and codeine | PASS |
| 13 | Search | PASS |

## Browser tests: 39 of 39 pass

Run with the page opened as a file, and again through a web server.

| Area | What was checked | Result |
|---|---|---|
| Pages | All four open; the Back button works | PASS |
| Filters | Gene, organisation, what is asked for, strength, two together, reset | PASS |
| Addresses | Filters are kept in a shared address; a wrong address is ignored | PASS |
| Empty result | Clear message, charts hidden, then come back | PASS |
| Table | 25 rows, show all, sort, clickable genes | PASS |
| Download | The CSV has the same rows as the table | PASS |
| Guidance window | Opens for all 255 pairs, by mouse and keyboard; Escape closes it | PASS |
| Genetic results | Every gene and result on the page has at least one medicine | PASS |
| Screen sizes | Nothing cut off at 1280, 768, 390 and 320 pixels | PASS |
| Dark mode | Changes the colours and is remembered | PASS |
| Safety | No browser errors, nothing loaded from other websites, warning always visible | PASS |

## Other checks

| Check | Result |
|---|---|
| Text contrast is at least 4.5 to 1 for the ten colour pairs measured, light and dark | PASS (lowest 5.6) |
| Data rebuilt from a new download of the source is identical | PASS |
| All tests pass on a fresh extract of the ZIP | PASS |
| Text compared with the live CPIC and ClinPGx websites | UNVERIFIED |
| Windows, Edge, Firefox, Safari and a real phone | UNVERIFIED |
| Screen reader | UNVERIFIED |
| The published website | UNVERIFIED (not published yet) |

## Final review

| Area | Status | Notes |
|---|---|---|
| Dataset integrity | PASS | Rebuilds exactly from version `5cef39c` |
| Analytical accuracy | PASS | Matches separate SQL answers |
| Project requirements | UNVERIFIED | No official SkillVersed marking guide was available |
| Source code | PASS | Runs with no errors |
| Dashboard functionality | PASS | 39 browser tests |
| Visual presentation | PASS | Screenshots reviewed on computer and phone sizes |
| Documentation | PASS | Figures match the tests |
| Reproducibility | PASS | Rebuilt by following the README |
| Privacy | PASS | No patient data, contact details or passwords |
| ZIP integrity | PASS | Extracted and tested |
| Overall readiness | READY TO PUBLISH | The author still needs to complete the checks in `ai_prompt_log.md` |
