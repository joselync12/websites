# Assignment 9 — Paper Materials (IEEE style)

Paste-ready LaTeX for the Assignment 9 write-up. **There is no
local `main.tex` in this repo** (checked 2026-11-19), so these are
section blocks to paste into an IEEEtran template on Overleaf.

## Files

| File | What it is |
|---|---|
| `sections.tex` | Title + Abstract + all 8 sections + tables + figure includes, ready to paste between `\begin{document}` … `\end{document}` |
| `references.bib` | All 11 references (10 DOI-verified papers + the Kaggle dataset) |

## How to assemble on Overleaf

1. New project → **IEEE Conference** (or IEEE Journal) template.
2. Upload `sections.tex`, `references.bib`, and the five PNGs
   from `../results/`:
   - `model_comparison.png`
   - `confusion_matrix_baseline.png`
   - `confusion_matrix_hybrid.png`
   - `pr_curve.png`
   - `blend_weight_sweep.png`
3. Paste the contents of `sections.tex` over the template's
   `\maketitle` … `\end{document}` body (keep the template's
   preamble; it already loads `graphicx` — add `booktabs` if the
   tables complain: `\usepackage{booktabs}`).
4. At the end, before `\end{document}`:

   ```latex
   \bibliographystyle{IEEEtran}
   \bibliography{references}
   ```

   (If the template uses a manual `thebibliography`, either run
   `bibtex` once and paste the `.bbl`, or use the 11 entries in
   `references.bib` as the source for manual `\bibitem`s.)
5. Compile. Expected: ~5 pages incl. figures.

## Reproducibility (same commands as the website page)

```bash
# Dataset (gitignored — download once)
# https://www.kaggle.com/datasets/danielfernandon/web-page-phishing-dataset
# Place at: Midterm/Phishing-Website-Detection/data/web-page-phishing.csv

cd Assignment9
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 run_experiments.py          # ~59 s, deterministic, rewrites results/
```

Dependencies: Python 3.13.3, scikit-learn 1.9.1, pandas 3.0.6,
numpy 2.5.4, matplotlib 3.11.2 (see `requirements.txt`).

Every number in `sections.tex` comes from
`../results/assignment9_results.json` (the single source of truth)
and matches `assignment-9.html` exactly. No number in the paper
was hand-entered from memory.

## Citation verification

All 10 paper DOIs were resolved via Crossref and confirmed to
land on the publisher page (IEEE Xplore, ACM DL, SpringerLink,
ScienceDirect, MDPI) on 2026-11-19. Metadata in `references.bib`
(Crossref titles/authors/pages) matches what is quoted in the
Related Work section. The Mankar et al. "ensemble models random
forest and extra trees deliver the best performance…" quote is
from the IEEE Xplore abstract of DOI `10.1109/MITADTSoCiCon60330.2024.10575452`.

## Honest-results policy

- The hybrid's gain (+0.0016 F1 tuned / +0.0013 matched-FPR) is
  reported **with** its FPR cost (+0.0140) and the single-seed
  caveat. The abstract, Results and Conclusion say "slightly",
  never "significantly".
- Domain-level leakage is labeled **NOT ASSESSABLE** (no URL
  column), not silently skipped.
- No claim is made that the hybrid's delta is statistically
  significant — follow-up experiment #1 (10 seeds) is listed for
  exactly that reason.
