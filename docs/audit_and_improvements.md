# Audit and improvements

This compares the first version (`pgx-dashboard`) with this one. The first version was kept unchanged.

**What the first version did well:** its data rebuilt exactly from the source, its filters and reset worked, it had no browser errors, it fitted a phone screen, and it warned that it was for education only.

## Problems found

| Level | Problem | Evidence |
|---|---|---|
| Critical | "391 gene-drug pairs" counted a pair once for each organisation | There are 255 different pairs |
| Critical | "5,707 recommendations" counted shared rows more than once | The source has 3,861 rows |
| High | "Strong" was shown when the strong grade was only for "use the standard dose" | 99 CPIC pairs shown as strong; 64 have a strong recommendation to change something |
| High | 'No recommendation' was never recognised, because the source writes 'No Recommendation' | These rows fell under "Not graded" |
| High | Messages for software users were shown as medical guidance | 58 rows |
| High | Some pairs showed guidance for a different gene | 25 pairs, 87 rows. BCHE with succinylcholine showed RYR1 and CACNA1S |
| High | All FDA records were called labels | 115 are labels and 141 are from the FDA's table of associations |
| High | Some guidance windows were too long to read | Amitriptyline showed 215 cards, 57,176 pixels tall |
| High | The data licence was not named | It is CC BY-SA 4.0, which has rules for sharing |
| Medium | The page showed no data when opened by double-click | It needed a local server |
| Medium | No automatic tests, and some checks passed by reading the code only | There was no `tests` folder |
| Medium | No comparison between organisations, and no search by genetic result | Three simple charts |
| Low | The author name was different from the rest of the portfolio | Now Pathan Abu Hurairah Rahman |

## Before and after

| Area | Original condition | Improvement | Evidence |
|---|---|---|---|
| Data preparation | Shared rows repeated, software messages kept | Rows joined, 58 messages removed, scores matched to names | Tests 2 to 5 |
| Analytical quality | Two wrong headline figures, misleading "Strong" | Pairs counted once. Strength counted only for a change. Agreement analysis added | 391 cells and 1,104 filter choices match SQL |
| Visualisations | Three charts, one empty at first | Six charts, each with a plain finding above it. Text is never cut off | Browser tests at four widths |
| Dashboard design | One long page | Four pages, light and dark mode, readable colours | Colour checks, screenshots |
| Dashboard functionality | Filters, sort and table | Also search by genetic result, clickable genes, CSV download, addresses that keep the filters | 39 browser tests |
| Source code | Calculations mixed with drawing | Calculations are in one file that can be tested alone | `assets/metrics.js` |
| Documentation | Six documents, some repeating | Shorter, plain English, licence corrected | This folder |
| Reproducibility | Data rebuilt; tests were done by hand | One command each for data, answers and tests | Rebuilt from a fresh copy with the same result |
| Overall professional readiness | A good first version with wrong key figures | Tested and ready to publish | Test report |

**Why these changes matter:** the first two figures were on the front of the page. A reader who checked them would have lost trust in everything else.
