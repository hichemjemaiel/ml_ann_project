import csv
import json
import logging
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import shap
import sklearn
from sklearn.model_selection import train_test_split

logger = logging.getLogger("ann_wdbc_api")

_CANDIDATE_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = (
    _CANDIDATE_ROOT
    if (_CANDIDATE_ROOT / "models" / "final_ann.joblib").is_file()
    else Path(__file__).resolve().parents[2]
)
DEFAULT_MODEL_PATH = PROJECT_ROOT / "models" / "final_ann.joblib"

COMPARISON_MODEL_FILES = {
    "ANN (Article 1x15)": "ann_article.joblib",
    "Logistic Regression": "logistic_regression.joblib",
    "SVM (RBF)": "svm_rbf.joblib",
    "KNN": "knn.joblib",
    "Decision Tree": "decision_tree.joblib",
    "Random Forest": "random_forest.joblib",
}


@dataclass(frozen=True)
class ModelBundle:
    model: Any
    threshold: float
    features: list[str]
    comparison_models: dict[str, Any] = field(default_factory=dict)
    metrics: dict[str, Any] = field(default_factory=dict)
    samples: list[dict[str, Any]] = field(default_factory=list)
    feature_stats: dict[str, dict[str, float]] = field(default_factory=dict)
    shap_importance: list[dict[str, Any]] = field(default_factory=list)
    mcnemar: list[dict[str, Any]] = field(default_factory=list)
    shap_explainer: Any = None


def resolve_model_path() -> Path:
    raw = os.getenv("MODEL_PATH")
    if not raw:
        return DEFAULT_MODEL_PATH
    p = Path(raw)
    return p if p.is_absolute() else (PROJECT_ROOT / p)


def _load_samples_and_stats(features: list[str]) -> tuple[list[dict[str, Any]], dict[str, dict[str, float]]]:
    data_path = PROJECT_ROOT / "data" / "wdbc.data"
    if not data_path.is_file():
        logger.warning("Dataset not found at %s; /samples and /feature-stats will be empty.", data_path)
        return [], {}

    rows = []
    with data_path.open("r", encoding="utf-8") as f:
        reader = csv.reader(f)
        for line in reader:
            if not line:
                continue
            rows.append(line)

    X = np.array([[float(v) for v in r[2:]] for r in rows], dtype=float)
    y = np.array([1 if r[1] == "M" else 0 for r in rows], dtype=int)
    indices = np.arange(len(rows))
    train_idx, _ = train_test_split(indices, test_size=0.2, stratify=y, random_state=42)
    train_set = set(train_idx.tolist())

    samples = []
    for i, r in enumerate(rows):
        samples.append({
            "index": i,
            "id": int(r[0]),
            "true_label": "malignant" if y[i] == 1 else "benign",
            "split": "train" if i in train_set else "test",
            "values": {feat: float(X[i, j]) for j, feat in enumerate(features)},
        })

    X_train = X[list(train_idx)]
    stats = {}
    for j, feat in enumerate(features):
        col = X_train[:, j]
        stats[feat] = {
            "min": float(np.min(col)),
            "max": float(np.max(col)),
            "mean": float(np.mean(col)),
        }
    return samples, stats, X_train


def _load_csv_records(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        return []
    with path.open("r", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def load_model_bundle() -> ModelBundle:
    logger.info(
        "Runtime versions: numpy=%s, scikit-learn=%s",
        np.__version__,
        sklearn.__version__,
    )
    model_path = resolve_model_path()
    if not model_path.is_file():
        raise FileNotFoundError(f"Model file not found at {model_path}")

    bundle = joblib.load(model_path)
    if not isinstance(bundle, dict):
        raise ValueError("Model bundle must be a dict.")

    for key in ("model", "threshold", "features"):
        if key not in bundle:
            raise ValueError(f"Missing required key '{key}' in model bundle.")

    model = bundle["model"]
    threshold = float(bundle["threshold"])
    features = list(bundle["features"])

    if len(features) != 30:
        raise ValueError(f"Expected 30 features, got {len(features)}.")
    if not hasattr(model, "predict_proba"):
        raise ValueError("Loaded model does not implement predict_proba.")

    saved_version = getattr(model, "_sklearn_version", None)
    if saved_version and saved_version != sklearn.__version__:
        logger.warning(
            "Model was saved with scikit-learn %s, but runtime is %s.",
            saved_version,
            sklearn.__version__,
        )

    models_dir = model_path.parent
    comparison_models: dict[str, Any] = {"ANN (Grid Search)": model}
    for name, fname in COMPARISON_MODEL_FILES.items():
        p = models_dir / fname
        if p.is_file():
            comparison_models[name] = joblib.load(p)

    metrics_path = models_dir / "metrics.json"
    metrics = json.loads(metrics_path.read_text(encoding="utf-8")) if metrics_path.is_file() else {}

    samples, feature_stats, X_train = _load_samples_and_stats(features)
    shap_importance = _load_csv_records(PROJECT_ROOT / "figures" / "shap_importance.csv")
    # The notebook writes human-readable column names; the frontend expects these keys.
    mcnemar = [
        {
            "model": r.get("ANN vs", ""),
            "b": r.get("b (ANN right only)", ""),
            "c": r.get("c (other right only)", ""),
            "p_value_cv": r.get("p-value (train OOF)", ""),
            "p_value_test": r.get("p-value (test)", ""),
            "significant_cv": r.get("significant (p<0.05)", ""),
        }
        for r in _load_csv_records(PROJECT_ROOT / "figures" / "mcnemar.csv")
    ]

    shap_explainer = None
    if len(X_train) > 0:
        bg = shap.sample(X_train, 100, random_state=42)
        shap_explainer = shap.Explainer(
            lambda x: model.predict_proba(x)[:, 1],
            bg,
            feature_names=features,
            seed=42,
        )

    logger.info(
        "Loaded %d models from %s (threshold=%.4f, n_features=%d, samples=%d)",
        len(comparison_models),
        models_dir,
        threshold,
        len(features),
        len(samples),
    )
    return ModelBundle(
        model=model,
        threshold=threshold,
        features=features,
        comparison_models=comparison_models,
        metrics=metrics,
        samples=samples,
        feature_stats=feature_stats,
        shap_importance=shap_importance,
        mcnemar=mcnemar,
        shap_explainer=shap_explainer,
    )
