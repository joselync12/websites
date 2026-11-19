#!/usr/bin/env python3
"""
Assignment 9 — Machine Learning-Based Phishing Website Detection
================================================================

Fair comparison of 10 traditional classifiers + an MLP-based hybrid,
on the Web Page Phishing Dataset, with:

  * ONE seeded, group-aware train/test split shared by every model
    (identical to the Assignment 6 / Midterm split, so the previously
    reported Decision Tree 81.41% and Random Forest 82.58% figures can
    be verified exactly).
  * Hyperparameter tuning and model selection using 3-fold
    stratified group cross-validation on the TRAINING data only.
  * Preprocessing (StandardScaler) fit inside the CV pipeline, i.e.
    only on training folds.
  * Phishing (label 1) treated as the positive class everywhere.
  * A hybrid that blends the MLP's phishing probability with the
    strongest traditional baseline's (calibrated) probability; the
    blend weight and decision thresholds are chosen on out-of-fold
    validation predictions from the training folds only.
  * The held-out test set is touched ONCE per final model.

Outputs (written to results/):
  * assignment9_results.json      — machine-readable results
  * model_comparison.png          — test-metric comparison chart
  * confusion_matrix_baseline.png — strongest traditional baseline
  * confusion_matrix_hybrid.png   — hybrid
  * pr_curve.png                  — precision–recall curves (test set)
  * blend_weight_sweep.png        — validation F1 vs blend weight

Usage:
    python3 Assignment9/run_experiments.py
"""

from __future__ import annotations

import json
import platform
import sys
import time
import warnings
from datetime import datetime, timezone
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # headless-safe
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
from sklearn.ensemble import (
    AdaBoostClassifier,
    ExtraTreesClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
)
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import (
    GridSearchCV,
    GroupShuffleSplit,
    StratifiedGroupKFold,
    cross_val_predict,
)
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC
from sklearn.tree import DecisionTreeClassifier

warnings.filterwarnings("ignore")

RANDOM_STATE = 42
TEST_SIZE = 0.2
CV_FOLDS = 3
POSITIVE_LABEL = 1  # phishing
PR_AUC_METHOD = "average precision (sklearn average_precision_score, step-wise)"

# Prior figures reported in the Midterm / Assignment 6 notebooks.
REFERENCE_DT_ACCURACY = 0.8141025641025641  # 81.41%
REFERENCE_RF_ACCURACY = 0.8257783882783882  # 82.58%

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
RESULTS_DIR = HERE / "results"

CSV_CANDIDATES = [
    REPO / "Midterm" / "Phishing-Website-Detection" / "data" / "web-page-phishing.csv",
    HERE / "web-page-phishing.csv",
    Path("/content/web-page-phishing.csv"),
]


def log(msg: str = "") -> None:
    print(msg, flush=True)


def find_dataset() -> Path:
    for p in CSV_CANDIDATES:
        if p.exists():
            return p
    raise FileNotFoundError(
        "web-page-phishing.csv not found. Download it from "
        "https://www.kaggle.com/datasets/danielfernandon/web-page-phishing-dataset "
        "and place it at Midterm/Phishing-Website-Detection/data/web-page-phishing.csv"
    )


# ---------------------------------------------------------------------------
# Metrics helper
# ---------------------------------------------------------------------------
def metrics_block(y_true: np.ndarray, y_pred: np.ndarray, y_score: np.ndarray) -> dict:
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision_phishing": float(precision_score(y_true, y_pred, pos_label=POSITIVE_LABEL)),
        "recall_phishing": float(recall_score(y_true, y_pred, pos_label=POSITIVE_LABEL)),
        "f1_phishing": float(f1_score(y_true, y_pred, pos_label=POSITIVE_LABEL)),
        "roc_auc": float(roc_auc_score(y_true, y_score)),
        "pr_auc_average_precision": float(average_precision_score(y_true, y_score)),
        "false_positive_rate": float(fp / (fp + tn)) if (fp + tn) else 0.0,
        "tn": int(tn),
        "fp": int(fp),
        "fn": int(fn),
        "tp": int(tp),
    }


def _run_end_indices(scores_desc: np.ndarray) -> np.ndarray:
    """Indices of the last row of each run of equal scores (descending order).

    A threshold t predicts positive for *every* row with score >= t, so F1/FPR
    must be evaluated at whole tie-groups, not at individual rows.
    """
    n = len(scores_desc)
    if n == 0:
        return np.array([], dtype=int)
    is_last = np.empty(n, dtype=bool)
    is_last[-1] = True
    is_last[:-1] = scores_desc[1:] != scores_desc[:-1]
    return np.flatnonzero(is_last)


def best_threshold_f1(y_true: np.ndarray, scores: np.ndarray) -> tuple[float, float]:
    """Threshold on the validation set that maximises phishing F1.

    Vectorised: sort by score descending, evaluate F1 at the end of each
    tie-group (equivalent to predicting score >= t for every unique t).
    """
    y_true = np.asarray(y_true).astype(int)
    scores = np.asarray(scores, dtype=float)
    order = np.argsort(-scores, kind="stable")
    scores_desc = scores[order]
    ys = y_true[order]
    cum_tp = np.cumsum(ys)
    idx = _run_end_indices(scores_desc)
    if idx.size == 0:
        return float(scores.min()), 0.0
    tp = cum_tp[idx].astype(float)
    n_pred = (idx + 1).astype(float)
    n_pos = float(cum_tp[-1])
    n_neg = float(len(ys) - n_pos)
    if n_pos == 0 or n_neg == 0:
        return float(scores_desc[idx[0]]), 0.0
    fp = n_pred - tp
    fn = n_pos - tp
    precision = tp / (tp + fp)
    recall = tp / (tp + fn)
    f1s = np.where((precision + recall) > 0, 2 * precision * recall / (precision + recall), 0.0)
    i = int(np.nanargmax(f1s))
    return float(scores_desc[idx[i]]), float(f1s[i])


def threshold_for_fpr(y_true: np.ndarray, scores: np.ndarray, target_fpr: float) -> float:
    """Threshold whose validation FPR is closest to target_fpr.

    Among equally-close thresholds the highest (most conservative) is chosen.
    """
    y_true = np.asarray(y_true).astype(int)
    scores = np.asarray(scores, dtype=float)
    order = np.argsort(-scores, kind="stable")
    scores_desc = scores[order]
    ys = y_true[order]
    n_neg_total = float((ys == 0).sum())
    if n_neg_total == 0:
        return float(scores.min())
    idx = _run_end_indices(scores_desc)
    cum_fp = np.cumsum(ys == 0)
    fprs = cum_fp[idx] / n_neg_total
    dist = np.abs(fprs - target_fpr)
    best = np.flatnonzero(dist <= dist.min() + 1e-12)
    return float(scores_desc[idx[best[0]]])


# ---------------------------------------------------------------------------
# 1. Load + clean + split
# ---------------------------------------------------------------------------
def load_and_split():
    csv_path = find_dataset()
    raw = pd.read_csv(csv_path)
    n_dupes = int(raw.duplicated().sum())
    df = raw.drop_duplicates().copy()

    X = df.drop(columns=["phishing"])
    y = df["phishing"].astype(int)
    feature_order = list(X.columns)

    # Group-aware split: rows with identical feature vectors always stay on
    # the same side of the split (leakage control). Same seed / same
    # parameters as Assignment 6 -> identical held-out test set.
    groups = pd.util.hash_pandas_object(X, index=False)
    gss = GroupShuffleSplit(n_splits=1, test_size=TEST_SIZE, random_state=RANDOM_STATE)
    train_idx, test_idx = next(gss.split(X, y, groups=groups))

    # Leakage assertion: no group hash appears on both sides.
    train_groups = set(groups.iloc[train_idx])
    test_groups = set(groups.iloc[test_idx])
    shared = train_groups & test_groups

    dataset_info = {
        "dataset_file": str(csv_path.relative_to(REPO)) if csv_path.is_relative_to(REPO) else str(csv_path),
        "dataset_source": "https://www.kaggle.com/datasets/danielfernandon/web-page-phishing-dataset",
        "original_rows": int(len(raw)),
        "duplicate_rows_removed": n_dupes,
        "cleaned_rows": int(len(df)),
        "features": len(feature_order),
        "feature_order": feature_order,
        "class_counts_cleaned": {str(k): int(v) for k, v in y.value_counts().sort_index().items()},
        "label_semantics": {"0": "legitimate", "1": "phishing (POSITIVE CLASS)"},
        "train_rows": int(len(train_idx)),
        "test_rows": int(len(test_idx)),
        "test_phishing_share": float(y.iloc[test_idx].mean()),
        "leakage_checks": {
            "duplicate_rows_removed_before_split": n_dupes,
            "group_definition": "hash of the 19-feature row (identical feature vectors = one group)",
            "groups_shared_between_train_and_test": int(len(shared)),
            "domain_level_leakage_check": (
                "NOT POSSIBLE — the dataset contains only numeric URL features, "
                "no raw URL or domain column. Documented as a limitation."
            ),
        },
    }
    return X.iloc[train_idx], X.iloc[test_idx], y.iloc[train_idx], y.iloc[test_idx], groups.iloc[train_idx], dataset_info


# ---------------------------------------------------------------------------
# 2. Models + grids
# ---------------------------------------------------------------------------
def build_models() -> dict:
    """name -> (pipeline, param_grid). Scaling lives inside the pipeline so
    it is fit only on training folds."""
    models = {}

    models["Logistic Regression"] = (
        Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=2000, random_state=RANDOM_STATE))]),
        {"clf__C": [0.1, 1.0, 10.0]},
    )

    models["Decision Tree"] = (
        DecisionTreeClassifier(random_state=RANDOM_STATE),
        {"max_depth": [5, 10, 20, None]},
    )

    models["Random Forest"] = (
        RandomForestClassifier(n_estimators=100, random_state=RANDOM_STATE, n_jobs=-1),
        {"max_depth": [10, 20, None]},
    )

    # Linear SVM has no native predict_proba -> calibrated (sigmoid, 3-fold,
    # fit on training folds only) so ROC-AUC / PR-AUC / blending work.
    models["Linear SVM"] = (
        Pipeline(
            [
                ("scaler", StandardScaler()),
                ("clf", CalibratedClassifierCV(LinearSVC(max_iter=5000, random_state=RANDOM_STATE), method="sigmoid", cv=CV_FOLDS)),
            ]
        ),
        {"clf__estimator__C": [0.1, 1.0, 10.0]},
    )

    models["KNN"] = (
        Pipeline([("scaler", StandardScaler()), ("clf", KNeighborsClassifier(n_jobs=-1))]),
        {"clf__n_neighbors": [5, 11, 21], "clf__weights": ["uniform", "distance"]},
    )

    models["Gaussian Naive Bayes"] = (
        GaussianNB(),
        {"var_smoothing": [1e-9, 1e-7]},
    )

    models["Histogram Gradient Boosting"] = (
        HistGradientBoostingClassifier(random_state=RANDOM_STATE),
        {"max_iter": [100, 200], "learning_rate": [0.1]},
    )

    models["Extra Trees"] = (
        ExtraTreesClassifier(n_estimators=100, random_state=RANDOM_STATE, n_jobs=-1),
        {"max_depth": [10, 20, None]},
    )

    # shrinkage is only valid for solver='lsqr'/'eigen' -> list of dicts.
    models["LDA"] = (
        Pipeline([("scaler", StandardScaler()), ("clf", LinearDiscriminantAnalysis())]),
        [
            {"clf__solver": ["svd"]},
            {"clf__solver": ["lsqr"], "clf__shrinkage": [None, "auto"]},
        ],
    )

    models["AdaBoost"] = (
        AdaBoostClassifier(random_state=RANDOM_STATE),
        {"n_estimators": [50, 100], "learning_rate": [0.5, 1.0]},
    )

    # MLP — trained on the same tabular features; component of the hybrid.
    models["MLP"] = (
        Pipeline([("scaler", StandardScaler()), ("clf", MLPClassifier(max_iter=400, early_stopping=True,
                                                                      validation_fraction=0.15,
                                                                      random_state=RANDOM_STATE))]),
        {"clf__hidden_layer_sizes": [(32,), (32, 16)], "clf__alpha": [1e-4]},
    )

    # Dummy floor reference (not one of the 10 traditional classifiers).
    from sklearn.dummy import DummyClassifier

    models["Dummy (most-frequent)"] = (DummyClassifier(strategy="most_frequent", random_state=RANDOM_STATE), {})
    return models


# ---------------------------------------------------------------------------
# 3. Main
# ---------------------------------------------------------------------------
def main() -> int:
    t_run_start = time.perf_counter()
    RESULTS_DIR.mkdir(exist_ok=True)

    log("=" * 78)
    log("Assignment 9 — ML-based phishing website detection")
    log("=" * 78)

    X_train, X_test, y_train, y_test, train_groups, dataset_info = load_and_split()
    log(f"Dataset : {dataset_info['dataset_file']}")
    log(f"Rows    : {dataset_info['original_rows']:,} raw -> {dataset_info['cleaned_rows']:,} cleaned "
        f"({dataset_info['duplicate_rows_removed']:,} duplicates removed)")
    log(f"Classes : {dataset_info['class_counts_cleaned']}  (1 = phishing = positive class)")
    log(f"Split   : {dataset_info['train_rows']:,} train / {dataset_info['test_rows']:,} test "
        f"(seed {RANDOM_STATE}, group-aware, test phishing share "
        f"{dataset_info['test_phishing_share']:.4f})")
    log(f"Leakage : groups shared across split = "
        f"{dataset_info['leakage_checks']['groups_shared_between_train_and_test']}")
    log()

    cv = StratifiedGroupKFold(n_splits=CV_FOLDS, shuffle=True, random_state=RANDOM_STATE)
    # Materialise the folds once and pass them explicitly, so every model uses
    # exactly the same training folds (and no `groups=` fit-parameter plumbing).
    cv_splits = list(cv.split(X_train, y_train, groups=train_groups))
    models = build_models()

    # ------------------------------------------------------------------
    # 3a. Prior-figure verification (exact Assignment 6 configurations)
    # ------------------------------------------------------------------
    log("-" * 78)
    log("Prior-figure verification (full training set, Assignment 6 configs)")
    log("-" * 78)
    verification = {}
    for name, ref_acc, est in [
        ("Decision Tree", REFERENCE_DT_ACCURACY, DecisionTreeClassifier(max_depth=10, random_state=RANDOM_STATE)),
        ("Random Forest", REFERENCE_RF_ACCURACY,
         RandomForestClassifier(n_estimators=100, max_depth=10, random_state=RANDOM_STATE, n_jobs=-1)),
    ]:
        est.fit(X_train, y_train)
        acc = float(accuracy_score(y_test, est.predict(X_test)))
        verification[name.lower().replace(" ", "_")] = {
            "reference_accuracy": ref_acc,
            "actual_accuracy_this_run": acc,
            "delta": acc - ref_acc,
            "exact_match": bool(acc == ref_acc),
        }
        log(f"  {name:16s} {acc:.10%}  reference {ref_acc:.10%}  "
            f"delta {acc - ref_acc:+.2e}  exact={acc == ref_acc}")
    log()

    # ------------------------------------------------------------------
    # 3b. Tune + evaluate the 10 traditional classifiers (+ MLP, + Dummy)
    # ------------------------------------------------------------------
    log("-" * 78)
    log("Model comparison — 3-fold stratified group CV on TRAINING data for")
    log("tuning/selection, then refit on all training rows, test ONCE")
    log("-" * 78)

    rows = []
    fitted = {}
    for name, (est, grid) in models.items():
        if grid:
            search = GridSearchCV(
                est, grid, scoring="f1", cv=cv_splits, n_jobs=-1, refit=True, return_train_score=False
            )
            t0 = time.perf_counter()
            search.fit(X_train, y_train)
            fit_s = time.perf_counter() - t0
            best = search.best_estimator_
            cv_f1 = float(search.best_score_)
            params = search.best_params_
            fold_keys = sorted(k for k in search.cv_results_ if k.startswith("split") and k.endswith("_test_score"))
            fold_scores = [float(search.cv_results_[k][search.best_index_]) for k in fold_keys]
            cv_std = float(np.std(fold_scores))
        else:
            t0 = time.perf_counter()
            best = est.fit(X_train, y_train)
            fit_s = time.perf_counter() - t0
            cv_f1, cv_std, params = None, None, {}

        t0 = time.perf_counter()
        pred = best.predict(X_test)
        pred_s = time.perf_counter() - t0

        if hasattr(best, "predict_proba"):
            score = best.predict_proba(X_test)[:, 1]
        else:  # pragma: no cover — all chosen models expose predict_proba
            score = best.decision_function(X_test)
            score = (score - score.min()) / (score.max() - score.min() + 1e-12)

        m = metrics_block(y_test.to_numpy(), pred, score)
        m.update({
            "model": name,
            "best_params": {k: (list(v) if isinstance(v, tuple) else v) for k, v in params.items()},
            "cv_f1_mean": cv_f1,
            "cv_f1_std": cv_std,
            "fit_seconds": fit_s,
            "predict_seconds": pred_s,
            "is_traditional_classifier": name not in ("MLP", "Dummy (most-frequent)"),
        })
        rows.append(m)
        fitted[name] = best
        log(f"  {name:32s} CV F1 {cv_f1 if cv_f1 is not None else float('nan'):.4f}  "
            f"test acc {m['accuracy']:.4f}  "
            f"F1 {m['f1_phishing']:.4f}  AUC {m['roc_auc']:.4f}  "
            f"AP {m['pr_auc_average_precision']:.4f}  fit {fit_s:.1f}s")
    log()

    traditional = [r for r in rows if r["is_traditional_classifier"]]
    # Strongest traditional baseline = highest VALIDATION (CV) F1.
    baseline_row = max(traditional, key=lambda r: r["cv_f1_mean"])
    baseline_name = baseline_row["model"]
    log(f"Strongest traditional baseline (highest validation F1): {baseline_name} "
        f"(CV F1 {baseline_row['cv_f1_mean']:.4f})")
    log()

    # ------------------------------------------------------------------
    # 3c. Hybrid: MLP blended with the (calibrated) strongest baseline
    # ------------------------------------------------------------------
    log("-" * 78)
    log("Hybrid — weighted blend of baseline and MLP probabilities")
    log("-" * 78)

    baseline_est = fitted[baseline_name]
    mlp_est = fitted["MLP"]

    # Out-of-fold validation probabilities from the TRAINING folds only
    # (used to pick the blend weight and the thresholds).
    oof_baseline = cross_val_predict(
        baseline_est, X_train, y_train, cv=cv_splits, method="predict_proba", n_jobs=-1
    )[:, 1]
    oof_mlp = cross_val_predict(
        mlp_est, X_train, y_train, cv=cv_splits, method="predict_proba", n_jobs=-1
    )[:, 1]
    y_train_np = y_train.to_numpy()

    # Sweep blend weight w in [0, 1]; p_hybrid = w*p_mlp + (1-w)*p_baseline
    sweep = []
    best_w, best_val_f1 = 0.5, -1.0
    for w in np.round(np.arange(0.0, 1.0001, 0.05), 2):
        blend = w * oof_mlp + (1.0 - w) * oof_baseline
        thr, val_f1 = best_threshold_f1(y_train_np, blend)
        sweep.append({"weight_mlp": float(w), "validation_f1_at_best_threshold": val_f1,
                      "best_threshold": thr})
        if val_f1 > best_val_f1:
            best_w, best_val_f1 = float(w), val_f1
    hybrid_thr = next(s for s in sweep if s["weight_mlp"] == best_w)["best_threshold"]
    log(f"  Best blend weight (MLP share) w = {best_w:.2f}  ->  validation F1 {best_val_f1:.4f}")
    log(f"  Hybrid decision threshold (validation-F1-optimal) t = {hybrid_thr:.4f}")

    # Baseline threshold: also chosen on validation data (F1-optimal).
    base_thr, base_val_f1 = best_threshold_f1(y_train_np, oof_baseline)
    base_fpr_val = metrics_block(y_train_np, (oof_baseline >= base_thr).astype(int), oof_baseline)["false_positive_rate"]
    log(f"  Baseline threshold (validation-F1-optimal) t = {base_thr:.4f} "
        f"(val F1 {base_val_f1:.4f}, val FPR {base_fpr_val:.4f})")

    # MLP gets its own validation-tuned threshold too (fair "MLP alone" row).
    mlp_thr, mlp_val_f1 = best_threshold_f1(y_train_np, oof_mlp)
    log(f"  MLP threshold (validation-F1-optimal) t = {mlp_thr:.4f} (val F1 {mlp_val_f1:.4f})")

    # Matched-FPR hybrid threshold: hybrid validation FPR closest to the
    # baseline's validation FPR. Test rates are reported as measured.
    matched_thr = threshold_for_fpr(y_train_np, best_w * oof_mlp + (1 - best_w) * oof_baseline, base_fpr_val)
    log(f"  Hybrid matched-FPR threshold (validation) t = {matched_thr:.4f}")

    # ---- Final test-set evaluation of baseline vs hybrid ----
    if hasattr(baseline_est, "predict_proba"):
        base_test_score = baseline_est.predict_proba(X_test)[:, 1]
    else:  # pragma: no cover
        s = baseline_est.decision_function(X_test)
        base_test_score = (s - s.min()) / (s.max() - s.min() + 1e-12)
    mlp_test_score = mlp_est.predict_proba(X_test)[:, 1]
    y_test_np = y_test.to_numpy()

    w = best_w
    hybrid_test_score = w * mlp_test_score + (1.0 - w) * base_test_score

    base_pred_default = (base_test_score >= 0.5).astype(int)
    base_pred_tuned = (base_test_score >= base_thr).astype(int)
    mlp_pred_tuned = (mlp_test_score >= mlp_thr).astype(int)
    hybrid_pred_default = (hybrid_test_score >= 0.5).astype(int)
    hybrid_pred_tuned = (hybrid_test_score >= hybrid_thr).astype(int)
    hybrid_pred_matched = (hybrid_test_score >= matched_thr).astype(int)

    mlp_row = next(r for r in rows if r["model"] == "MLP")

    hybrid_results = {
        "motivation": (
            "Tree ensembles and linear models each capture a different aspect of the "
            "same URL features: tree ensembles model non-linear feature interactions "
            "but can be poorly calibrated near the decision boundary, while a small "
            "MLP learns smooth non-linear combinations. Blending their phishing "
            "probabilities averages two partially uncorrelated error patterns."
        ),
        "formula": "p_hybrid(x) = w * p_MLP(x) + (1 - w) * p_baseline(x)",
        "blend_weight_mlp": w,
        "blend_weight_baseline": 1.0 - w,
        "weight_selection": "max validation F1 over w in {0.00, 0.05, ..., 1.00} on out-of-fold training predictions",
        "weight_sweep": sweep,
        "thresholds": {
            "baseline_default": 0.5,
            "baseline_validation_f1_optimal": base_thr,
            "mlp_validation_f1_optimal": mlp_thr,
            "hybrid_default": 0.5,
            "hybrid_validation_f1_optimal": hybrid_thr,
            "hybrid_matched_validation_fpr": matched_thr,
            "matched_target_validation_fpr": base_fpr_val,
            "selection_data": "out-of-fold predictions on the training set (3-fold stratified group CV); test set never used",
        },
        "test_comparison": {
            "baseline_default_threshold": metrics_block(y_test_np, base_pred_default, base_test_score),
            "baseline_validation_tuned_threshold": metrics_block(y_test_np, base_pred_tuned, base_test_score),
            "mlp_only_default_threshold": metrics_block(y_test_np, (mlp_test_score >= 0.5).astype(int), mlp_test_score),
            "mlp_only_validation_tuned_threshold": metrics_block(y_test_np, mlp_pred_tuned, mlp_test_score),
            "hybrid_default_threshold": metrics_block(y_test_np, hybrid_pred_default, hybrid_test_score),
            "hybrid_validation_tuned_threshold": metrics_block(y_test_np, hybrid_pred_tuned, hybrid_test_score),
            "hybrid_matched_fpr_threshold": metrics_block(y_test_np, hybrid_pred_matched, hybrid_test_score),
        },
        "calibration_note": (
            "Linear SVM has no native predict_proba; it is wrapped in "
            "CalibratedClassifierCV(method='sigmoid', cv=3), fit inside the "
            "training folds only."
        ),
    }

    b_def = hybrid_results["test_comparison"]["baseline_default_threshold"]
    b_tun = hybrid_results["test_comparison"]["baseline_validation_tuned_threshold"]
    h_def = hybrid_results["test_comparison"]["hybrid_default_threshold"]
    h_tun = hybrid_results["test_comparison"]["hybrid_validation_tuned_threshold"]
    h_mat = hybrid_results["test_comparison"]["hybrid_matched_fpr_threshold"]
    log(f"  Test  baseline (t={0.5:.2f}): acc {b_def['accuracy']:.4f} F1 {b_def['f1_phishing']:.4f} "
        f"recall {b_def['recall_phishing']:.4f} FPR {b_def['false_positive_rate']:.4f}")
    log(f"  Test  hybrid   (t={0.5:.2f}): acc {h_def['accuracy']:.4f} F1 {h_def['f1_phishing']:.4f} "
        f"recall {h_def['recall_phishing']:.4f} FPR {h_def['false_positive_rate']:.4f}")
    log(f"  Test  hybrid   (t={hybrid_thr:.3f}): acc {h_tun['accuracy']:.4f} F1 {h_tun['f1_phishing']:.4f} "
        f"recall {h_tun['recall_phishing']:.4f} FPR {h_tun['false_positive_rate']:.4f}")
    log(f"  Test  hybrid (matched-FPR t={matched_thr:.3f}): F1 {h_mat['f1_phishing']:.4f} "
        f"recall {h_mat['recall_phishing']:.4f} FPR {h_mat['false_positive_rate']:.4f} "
        f"(baseline tuned FPR {b_tun['false_positive_rate']:.4f})")
    delta_f1 = h_tun["f1_phishing"] - b_tun["f1_phishing"]
    delta_fpr = h_tun["false_positive_rate"] - b_tun["false_positive_rate"]
    delta_f1_matched = h_mat["f1_phishing"] - b_tun["f1_phishing"]
    delta_auc = h_tun["roc_auc"] - b_tun["roc_auc"]
    delta_ap = h_mat["pr_auc_average_precision"] - b_tun["pr_auc_average_precision"]
    hybrid_helped = bool(delta_f1 > 0)
    log(f"  Delta F1 (hybrid - baseline, tuned thresholds): {delta_f1:+.4f}  "
        f"delta FPR {delta_fpr:+.4f}  -> hybrid_helped = {hybrid_helped}")
    log(f"  Delta F1 at matched FPR: {delta_f1_matched:+.4f}   delta ROC-AUC: {delta_auc:+.4f}")
    hybrid_results["honest_verdict"] = {
        "hybrid_helped_f1": hybrid_helped,
        "delta_f1_vs_baseline_tuned": delta_f1,
        "delta_fpr_vs_baseline_tuned": delta_fpr,
        "delta_f1_at_matched_fpr": delta_f1_matched,
        "delta_roc_auc_vs_baseline": delta_auc,
        "delta_pr_auc_vs_baseline": delta_ap,
        "note": "Reported as measured; if the delta is <= 0 the hybrid is reported as NOT helping.",
    }
    log()

    # ------------------------------------------------------------------
    # 3d. Charts
    # ------------------------------------------------------------------
    log("-" * 78)
    log("Charts")
    log("-" * 78)
    chart_paths = []

    # (1) model comparison — test accuracy + F1
    plot_rows = sorted(traditional + [mlp_row], key=lambda r: r["f1_phishing"])
    labels = [r["model"] for r in plot_rows]
    accs = [r["accuracy"] for r in plot_rows]
    f1s = [r["f1_phishing"] for r in plot_rows]
    y_pos = np.arange(len(labels))
    fig, ax = plt.subplots(figsize=(9.5, 5.2))
    h = 0.38
    ax.barh(y_pos + h / 2, accs, height=h, color="#7c6ff0", edgecolor="#4fd8c4", label="Accuracy")
    ax.barh(y_pos - h / 2, f1s, height=h, color="#4fd8c4", edgecolor="#7c6ff0", label="F1 (phishing)")
    ax.axvline(dataset_info["test_phishing_share"], color="orange", linestyle="--", linewidth=1.2,
               label=f"always-say-phishing floor ({dataset_info['test_phishing_share']:.2%})")
    for i, (a, f) in enumerate(zip(accs, f1s)):
        ax.text(a + 0.01, i + h / 2, f"{a:.3f}", va="center", fontsize=8)
        ax.text(f + 0.01, i - h / 2, f"{f:.3f}", va="center", fontsize=8)
    ax.set_yticks(y_pos)
    ax.set_yticklabels(labels)
    ax.set_xlim(0, 1.06)
    ax.set_xlabel("Score on held-out test set")
    ax.set_title("Assignment 9 — 10 traditional classifiers + MLP (measured)")
    ax.legend(loc="lower right", fontsize=8)
    fig.tight_layout()
    p = RESULTS_DIR / "model_comparison.png"
    fig.savefig(p, dpi=150)
    plt.close(fig)
    chart_paths.append(str(p))
    log(f"  saved {p.name}")

    # (2) + (3) confusion matrices
    for tag, pred in [("baseline", base_pred_tuned), ("hybrid", hybrid_pred_tuned)]:
        cm = confusion_matrix(y_test_np, pred, labels=[0, 1])
        fig, ax = plt.subplots(figsize=(5.2, 4.4))
        im = ax.imshow(cm, cmap="Blues")
        ax.set_xticks([0, 1], ["Legitimate (0)", "Phishing (1)"])
        ax.set_yticks([0, 1], ["Legitimate (0)", "Phishing (1)"])
        ax.set_xlabel("Predicted")
        ax.set_ylabel("Actual")
        for (i, j), v in np.ndenumerate(cm):
            ax.text(j, i, str(v), ha="center", va="center",
                    color="white" if v > cm.max() / 2 else "#12233b", fontsize=13, fontweight="bold")
        title = ("Strongest traditional baseline" if tag == "baseline" else "Hybrid (MLP + baseline blend)")
        ax.set_title(f"{title}\nconfusion matrix — held-out test set")
        fig.colorbar(im, fraction=0.046, pad=0.04)
        fig.tight_layout()
        p = RESULTS_DIR / f"confusion_matrix_{tag}.png"
        fig.savefig(p, dpi=150)
        plt.close(fig)
        chart_paths.append(str(p))
        log(f"  saved {p.name}")

    # (4) precision–recall curves from actual test predictions
    fig, ax = plt.subplots(figsize=(7.2, 5.4))
    for label, score in [
        (f"{baseline_name} (baseline)", base_test_score),
        ("MLP only", mlp_test_score),
        (f"Hybrid (w={w:.2f})", hybrid_test_score),
    ]:
        prec, rec, _ = precision_recall_curve(y_test_np, score)
        ap = average_precision_score(y_test_np, score)
        ax.plot(rec, prec, linewidth=2, label=f"{label} — AP {ap:.4f}")
    ax.set_xlabel("Recall (phishing)")
    ax.set_ylabel("Precision (phishing)")
    ax.set_title("Precision–Recall curves — held-out test set (positive class = phishing)")
    ax.set_xlim(0, 1.02)
    ax.set_ylim(0, 1.02)
    ax.axhline(dataset_info["test_phishing_share"], color="gray", linestyle=":",
               label=f"prevalence {dataset_info['test_phishing_share']:.3f}")
    ax.legend(loc="lower left", fontsize=8)
    ax.grid(alpha=0.3)
    fig.tight_layout()
    p = RESULTS_DIR / "pr_curve.png"
    fig.savefig(p, dpi=150)
    plt.close(fig)
    chart_paths.append(str(p))
    log(f"  saved {p.name}")

    # (5) blend weight sweep
    fig, ax = plt.subplots(figsize=(7.2, 4.6))
    xs = [s["weight_mlp"] for s in sweep]
    ys = [s["validation_f1_at_best_threshold"] for s in sweep]
    ax.plot(xs, ys, marker="o", markersize=4, color="#7c6ff0", label="Validation F1")
    ax.axvline(w, color="#4fd8c4", linestyle="--", label=f"selected w = {w:.2f}")
    ax.set_xlabel("Blend weight w (share of MLP probability)")
    ax.set_ylabel("Validation F1 (out-of-fold, training folds)")
    ax.set_title("Hybrid blend-weight selection — validation only")
    ax.grid(alpha=0.3)
    ax.legend(fontsize=8)
    fig.tight_layout()
    p = RESULTS_DIR / "blend_weight_sweep.png"
    fig.savefig(p, dpi=150)
    plt.close(fig)
    chart_paths.append(str(p))
    log(f"  saved {p.name}")
    log()

    # ------------------------------------------------------------------
    # 3e. Machine-readable results
    # ------------------------------------------------------------------
    results = {
        "metadata": {
            "assignment": 9,
            "title": "Assignment 9 — Phishing Website Detection",
            "generated_utc": datetime.now(timezone.utc).isoformat(),
            "python": platform.python_version(),
            "scikit_learn": sklearn.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
            "random_state": RANDOM_STATE,
            "cv": f"{CV_FOLDS}-fold StratifiedGroupKFold(shuffle=True, random_state={RANDOM_STATE}) on training data only",
            "test_split": f"GroupShuffleSplit(test_size={TEST_SIZE}, random_state={RANDOM_STATE}) — identical to Assignment 6",
            "positive_class": "phishing (label 1)",
            "pr_auc_method": PR_AUC_METHOD,
            "fpr_definition": "FP / (FP + TN)",
            "total_run_seconds": time.perf_counter() - t_run_start,
        },
        "dataset": dataset_info,
        "prior_figure_verification": verification,
        "model_comparison": rows,
        "baseline_selection": {
            "criterion": "highest validation F1 (mean 3-fold CV F1 on training data)",
            "selected": baseline_name,
            "validation_f1": baseline_row["cv_f1_mean"],
            "test_metrics": {k: baseline_row[k] for k in (
                "accuracy", "precision_phishing", "recall_phishing", "f1_phishing",
                "roc_auc", "pr_auc_average_precision", "false_positive_rate",
                "tn", "fp", "fn", "tp")},
        },
        "mlp": {k: mlp_row[k] for k in (
            "accuracy", "precision_phishing", "recall_phishing", "f1_phishing",
            "roc_auc", "pr_auc_average_precision", "false_positive_rate",
            "tn", "fp", "fn", "tp", "fit_seconds", "cv_f1_mean", "best_params")},
        "hybrid": hybrid_results,
        "charts": chart_paths,
    }

    out = RESULTS_DIR / "assignment9_results.json"
    with open(out, "w") as f:
        json.dump(results, f, indent=2)
    log(f"Wrote {out}")

    log()
    log("=" * 78)
    log(f"Done in {time.perf_counter() - t_run_start:.1f}s")
    log(f"Strongest traditional baseline : {baseline_name}")
    log(f"Hybrid helped (F1)             : {hybrid_helped} (delta {delta_f1:+.4f})")
    log("=" * 78)
    return 0


if __name__ == "__main__":
    sys.exit(main())
