# Interview notes (for you only, do not upload)

**In one sentence:** "I built a dashboard that brings together guidance from CPIC, DPWG and the FDA on how genes affect medicines, and shows where they agree."

**What is pharmacogenomics?** How a person's genes change the way a medicine works for them.

**What is a Poor Metabolizer?** Someone whose version of a gene breaks a medicine down slowly, or not at all. Depending on the medicine, it may build up or fail to work.

**A good example:** clopidogrel and CYP2C19. The body has to activate clopidogrel. A Poor Metabolizer makes less of the active form, so CPIC says to avoid it if possible and use another medicine.

**What was the hardest problem?** Counting. The first version said 391 pairs, but it counted a pair again for each organisation. The right number is 255.

**How do you know the figures are right?** They are calculated twice: by JavaScript in the page, and by SQL from the original source. They match for 1,104 filter choices.

**Do CPIC and DPWG agree?** In 77 of 112 genetic results, or 69%. That only compares whether they ask for a change, not the exact dose.

**Why no machine learning?** The data is published rules. There is nothing suitable to predict.

**What are the limits?** It is a snapshot from 18 December 2026, it does not show how common each result is, and it is not medical advice.

**Did you use AI?** Yes. Claude helped to build and test it. The log in the repository shows its mistakes and how they were found.
