# Assignment 9 — Machine Learning-Based Phishing Website Detection

A fair comparison of **10 traditional classifiers** plus a **hybrid MLP-blend
algorithm** on the Web Page Phishing Dataset, with one shared seeded split,
training-only preprocessing, cross-validated tuning, and a single held-out test
set.

## Research question

> On identical data and an identical split, how do ten classical classifiers
> compare for phishing detection, and does blending a small MLP's phishing
> probability with the strongest traditional baseline improve on that baseline?

## What lives here

| File | Purpose |
|---|---|
| `run_experiments.py` | The whole experiment: load → clean → split → tune → compare → hybrid → charts → JSON |
| `requirements.txt` | Python dependencies |
| `results/assignment9_results.json` | Machine-readable results (every number reported on the page and in the paper) |
| `results/model_comparison.png` | Accuracy / F1 comparison chart for all 11 models |
| `results/confusion_matrix_baseline.png` | Confusion matrix — strongest traditional baseline (Random Forest) |
| `results/confusion_matrix_hybrid.png` | Confusion matrix — hybrid |
| `results/pr_curve.png` | Precision–recall curves (baseline, MLP, hybrid) from actual test predictions |
| `results/blend_weight_sweep.png` | Validation F1 vs blend weight (how `w` was chosen) |
| `paper/sections.tex` | IEEE-ready LaTeX sections for the Overleaf project |
| `paper/references.bib` | BibTeX entries (each DOI verified against its publisher) |
| `paper/README.md` | Paste instructions + reproduction commands |

## Dataset

**Web Page Phishing Dataset** by Daniel Fernandon (Kaggle):
https://www.kaggle.com/datasets/danielfernandon/web-page-phishing-dataset

- 100,077 rows × 19 numeric URL features + label (`phishing`: 0 = legitimate,
  **1 = phishing = positive class**)
- 78,186 exact duplicate rows removed → **21,891 rows** (6,019 legitimate /
  15,872 phishing)
- The script locates the CSV at
  `Midterm/Phishing-Website-Detection/data/web-page-phishing.csv`
  (that directory is git-ignored as a nested repo — download the CSV from
  Kaggle if it is missing)

## Experimental design (fairness rules)

1. **One split for everything** — `GroupShuffleSplit(test_size=0.2,
   random_state=42)` with groups = hash of the 19-feature row, so identical
   feature vectors never cross the split. Same split as Assignment 6, so the
   earlier reported figures are verifiable: 17,523 train / 4,368 test.
2. **Leakage check** — 0 groups shared between train and test (asserted in the
   run log). Domain-level leakage cannot be checked: the dataset has no
   URL/domain column (documented as a limitation).
3. **Training-only preprocessing** — `StandardScaler` lives inside each
   pipeline, so it is fit only on training folds.
4. **Tuning/selection on training folds** — 3-fold `StratifiedGroupKFold`,
   `scoring='f1'`, phishing = positive class. The test set is scored once,
   after all choices are frozen.
5. **Baseline selection by validation F1**, then its final test performance
   reported.
6. **Hybrid weight and thresholds** chosen on out-of-fold predictions from the
   same training folds; test set never used for selection.
7. **PR-AUC = average precision** (`sklearn.metrics.average_precision_score`,
   step-wise); FPR = FP/(FP+TN).

## Measured results (from the run that produced the committed JSON)

Run: 2026-11-19, Python 3.13.3 / scikit-learn 1.9.1, ~59 s wall clock.

**Prior-figure verification (exact match, delta = 0.0):**

| Model | Reference | This run |
|---|---|---|
| Decision Tree (`max_depth=10`) | 81.41% | 81.4102564103% |
| Random Forest (100×`max_depth=10`) | 82.58% | 82.5778388278% |

**10 traditional classifiers + MLP** (test set, threshold 0.5):

| Model | Accuracy | F1 (ph) | ROC-AUC | AP | FPR | Val F1 (3-fold) | Fit |
|---|---|---|---|---|---|---|---|
| Histogram Gradient Boosting | 0.8317 | 0.8882 | 0.8980 | 0.9629 | 0.3753 | 0.8809 | 2.4 s |
| Extra Trees | 0.8203 | 0.8875 | 0.8855 | 0.9575 | 0.5739 | 0.8824 | 3.8 s |
| **Random Forest** | 0.8292 | 0.8873 | 0.8978 | 0.9623 | 0.4016 | **0.8827** | 4.4 s |
| KNN | 0.8239 | 0.8823 | 0.8850 | 0.9549 | 0.3736 | 0.8713 | 3.7 s |
| MLP (not a "traditional" model) | 0.8201 | 0.8805 | 0.8841 | 0.9577 | 0.4007 | 0.8718 | 12.4 s |
| Decision Tree | 0.8141 | 0.8762 | 0.8623 | 0.9336 | 0.4033 | 0.8666 | 0.8 s |
| AdaBoost | 0.7901 | 0.8629 | 0.8438 | 0.9400 | 0.5048 | 0.8589 | 3.7 s |
| LDA | 0.7777 | 0.8624 | 0.8127 | 0.9275 | 0.6912 | 0.8526 | 0.5 s |
| Logistic Regression | 0.7850 | 0.8592 | 0.8377 | 0.9399 | 0.5066 | 0.8520 | 8.8 s |
| Linear SVM (sigmoid-calibrated) | 0.7823 | 0.8563 | 0.8370 | 0.9397 | 0.4899 | 0.8490 | 1.6 s |
| Gaussian Naive Bayes | 0.4492 | 0.4166 | 0.7893 | 0.9078 | 0.0350 | 0.4143 | 0.3 s |
| Dummy (floor) | 0.7383 | 0.8495 | 0.5000 | 0.7383 | 1.0000 | — | 0.0 s |

- **Strongest traditional baseline (highest validation F1): Random Forest**
  (val F1 0.8827) → test accuracy 82.92%, F1 0.8873, recall 0.9110,
  FPR 0.4016, ROC-AUC 0.8978, AP 0.9623.
- All 10 requested classifiers ran on this Mac — **no replacements were needed.**

**Hybrid** (`p_hybrid = 0.25·p_MLP + 0.75·p_RF`, weight and thresholds chosen
on out-of-fold training predictions):

| Configuration | Accuracy | F1 (ph) | Recall (ph) | FPR |
|---|---|---|---|---|
| Baseline, t = 0.5 | 0.8292 | 0.8873 | 0.9110 | 0.4016 |
| Baseline, validation-tuned t = 0.4482 | 0.8288 | 0.8906 | 0.9442 | 0.4969 |
| MLP alone, validation-tuned t = 0.3952 | 0.8127 | 0.8809 | 0.9377 | 0.5398 |
| **Hybrid, t = 0.5** | **0.8304** | 0.8879 | 0.9104 | **0.3955** |
| **Hybrid, validation-tuned t = 0.4339** | **0.8304** | **0.8922** | **0.9513** | 0.5109 |
| Hybrid, matched-FPR t = 0.4429 | 0.8304 | 0.8919 | 0.9479 | 0.5013 |

Honest verdict (as measured): the hybrid helps **slightly**, not dramatically —
+0.0016 F1 at validation-tuned thresholds, +0.0013 F1 at matched FPR, +0.0021
ROC-AUC — but at matched-FPR its test FPR is 0.5013 vs the baseline's 0.4969,
so the F1 gain comes with a small false-positive cost. Full detail in
`results/assignment9_results.json` → `hybrid.honest_verdict`.

## How to run

```bash
cd Assignment9
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 run_experiments.py
```

The script prints the full run log (including the leakage assertion and the
prior-figure verification) and rewrites everything under `results/`.
Runtime: about 1 minute on an Apple Silicon Mac; deterministic — `random_state=42`
everywhere.

Google Colab: upload `web-page-phishing.csv` (from the Kaggle link above) and
`run_experiments.py`, then `!python run_experiments.py`.

## Honesty rules followed

- Every number above is produced by actually running `run_experiments.py`.
- The 81.41% / 82.58% figures are **re-verified in the same run** and reported
  with their deltas (both exact matches).
- The test set is used once, after all selections (model, hyperparameters,
  blend weight, thresholds) are frozen on training folds.
- The hybrid's improvement is reported as measured, including its small
  false-positive cost — no rounding in its favor.
- Domain-level leakage cannot be assessed with this dataset (no URL column);
  it is stated as a limitation rather than glossed over.
