# Case study: genes and medicines

**Author:** Pathan Abu Hurairah Rahman

## The problem

A person's genes can change how a medicine works. For example, CPIC says people with the HLA-B\*57:01 variant should not take abacavir. Three organisations publish guidance like this: CPIC, DPWG and the FDA. It is spread over hundreds of documents, so it is hard to see the whole picture.

**Questions:**
1. Which genes and medicines have guidance, and who gives it?
2. What does the guidance ask for, and how strongly?
3. Do CPIC and DPWG agree?
4. For one genetic result, which medicines have guidance?

The topic links to Pharmacogenomics and Personalised Medicine, part of the author's MSc Bioinformatics.

## The data

- **Source:** 381 annotated documents in the PharmCAT repository, version `5cef39c`, 18 December 2026.
- **Size:** 3,861 rows of guidance, 32 genes and 203 medicines.
- **Licence:** CC BY-SA 4.0. No patient data.

## Method

1. **Read** the guidance and the genetic results from the source files.
2. **Clean:** 58 rows were removed because they are instructions for software users, such as "xN is not a valid input". HTML was turned into plain text.
3. **Group:** identical guidance was joined, leaving 1,322 separate pieces.
4. **Match** activity scores to their names, such as Poor Metabolizer.
5. **Count** each gene and medicine pair once.
6. **Test** every figure against SQL that reads the original source separately.

## Findings

| Finding | Evidence | What it means |
|---|---|---|
| Most guidance comes from one organisation | 160 of 255 pairs (63%); 122 are FDA only | One organisation alone gives a partial picture |
| A few genes matter most | CYP2D6 has 65 medicines, G6PD 31, CYP2C19 24, CYP2C9 21 | These genes are a good place to start learning |
| Organisations ask for different things | CPIC most often names another medicine (83%), DPWG a dose (82%) | They are written for different uses |
| Not all CPIC guidance is strong | 64 of 108 pairs (59%) have a strong recommendation to change something | Strength should be read together with the advice |
| CPIC and DPWG often agree, but not always | 77 of 112 genetic results (69%) | 12 medicines have at least one difference to look at |

## Decisions

- **"Strong" counts only when it asks for a change.** Many documents also give a strong grade to "use the standard dose". Counting that would make 99 pairs look strong instead of 64.
- **The organisations are shown side by side, not merged.** Merging would hide their differences.
- **Agreement is simple:** does each organisation mark a change, yes or no? Guidance that needs two genes is left out.
- **No machine learning.** The data is a set of published rules. There is nothing suitable to predict, so a model would add nothing.

## Limits

- It is a snapshot. Guidelines change.
- The marks for "dose" and "another medicine" come from the source's curators. They were not checked again here.
- More pairs does not mean more importance. Some genes have been studied more.
- It does not show how common each genetic result is.
- The text was not compared with the live CPIC website.
- It is for education only.

## Next steps

1. Add how common each genetic result is in different populations.
2. Compare two versions of the data to show what changed.
3. Ask a pharmacist to review the wording.
