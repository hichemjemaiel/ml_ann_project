import logging
import os
import time
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.model_loader import ModelBundle, load_model_bundle
from app.schemas import (
    BatchPredictRequest,
    BatchPredictResponse,
    CompareModelResult,
    CompareResponse,
    ExplainResponse,
    FeaturesResponse,
    HealthResponse,
    PredictRequest,
    PredictResponse,
    ShapFeatureContribution,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s - %(message)s",
)
logger = logging.getLogger("ann_wdbc_api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.bundle = load_model_bundle()
    yield


app = FastAPI(
    title="WDBC Breast Cancer ANN API",
    description=(
        "REST API serving the trained scikit-learn ANN (MLPClassifier + StandardScaler) "
        "for the WDBC breast cancer dataset. Educational project, not for clinical use."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = [
        {"loc": err.get("loc"), "msg": err.get("msg"), "type": err.get("type")}
        for err in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errors})


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    logger.info(
        "%s %s -> %d (%.2f ms)",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
    )
    return response


def _get_bundle(request: Request) -> ModelBundle:
    return request.app.state.bundle


def _build_feature_vector(values: dict[str, float], expected_features: list[str]) -> list[float]:
    expected_set = set(expected_features)
    received_set = set(values.keys())

    missing = [f for f in expected_features if f not in received_set]
    unknown = sorted(received_set - expected_set)

    if missing or unknown:
        parts = []
        if missing:
            parts.append(f"Missing features ({len(missing)}): {missing[:5]}")
        if unknown:
            parts.append(f"Unknown features ({len(unknown)}): {unknown[:5]}")
        raise HTTPException(status_code=422, detail="; ".join(parts))

    return [float(values[f]) for f in expected_features]


def _format_prediction(prob: float, threshold: float) -> PredictResponse:
    label = "malignant" if prob >= threshold else "benign"
    return PredictResponse(
        probability_malignant=prob,
        threshold=threshold,
        prediction=label,
    )


@app.get("/health", response_model=HealthResponse, tags=["System"])
def health(request: Request) -> HealthResponse:
    bundle = _get_bundle(request)
    return HealthResponse(
        status="ok",
        n_features=len(bundle.features),
        threshold=bundle.threshold,
    )


@app.get("/features", response_model=FeaturesResponse, tags=["Metadata"])
def features(request: Request) -> FeaturesResponse:
    bundle = _get_bundle(request)
    return FeaturesResponse(features=bundle.features)


@app.post("/predict", response_model=PredictResponse, tags=["Prediction"])
def predict(payload: PredictRequest, request: Request) -> PredictResponse:
    bundle = _get_bundle(request)
    row = _build_feature_vector(payload.values, bundle.features)
    X = np.array([row], dtype=float)
    prob = float(bundle.model.predict_proba(X)[0, 1])
    return _format_prediction(prob, bundle.threshold)


@app.post("/predict/batch", response_model=BatchPredictResponse, tags=["Prediction"])
def predict_batch(payload: BatchPredictRequest, request: Request) -> BatchPredictResponse:
    bundle = _get_bundle(request)
    rows = [_build_feature_vector(p.values, bundle.features) for p in payload.patients]
    X = np.array(rows, dtype=float)
    probs = bundle.model.predict_proba(X)[:, 1]
    return BatchPredictResponse(
        results=[_format_prediction(float(p), bundle.threshold) for p in probs]
    )


@app.get("/models", tags=["Comparison"])
def get_models(request: Request) -> dict:
    bundle = _get_bundle(request)
    return {
        **bundle.metrics,
        "mcnemar": bundle.mcnemar,
    }


@app.post("/compare", response_model=CompareResponse, tags=["Comparison"])
def compare_models(payload: PredictRequest, request: Request) -> CompareResponse:
    bundle = _get_bundle(request)
    row = _build_feature_vector(payload.values, bundle.features)
    X = np.array([row], dtype=float)
    results = []
    for name, mdl in bundle.comparison_models.items():
        prob = float(mdl.predict_proba(X)[0, 1])
        thr = bundle.threshold if name == "ANN (Grid Search)" else 0.50
        label = "malignant" if prob >= thr else "benign"
        results.append(
            CompareModelResult(
                name=name,
                probability_malignant=prob,
                threshold=thr,
                prediction=label,
            )
        )
    return CompareResponse(results=results)


@app.get("/samples", tags=["Data"])
def get_samples(request: Request, split: str | None = None) -> dict:
    bundle = _get_bundle(request)
    samples = bundle.samples
    if split in ("train", "test"):
        samples = [s for s in samples if s["split"] == split]
    return {"samples": samples}


@app.get("/feature-stats", tags=["Data"])
def get_feature_stats(request: Request) -> dict:
    bundle = _get_bundle(request)
    return {"stats": bundle.feature_stats}


@app.get("/explain/importance", tags=["Explainability"])
def get_explain_importance(request: Request) -> dict:
    bundle = _get_bundle(request)
    return {"importance": bundle.shap_importance}


@app.post("/explain", response_model=ExplainResponse, tags=["Explainability"])
def explain_prediction(payload: PredictRequest, request: Request) -> ExplainResponse:
    bundle = _get_bundle(request)
    if bundle.shap_explainer is None:
        raise HTTPException(status_code=503, detail="SHAP explainer is not available.")
    row = _build_feature_vector(payload.values, bundle.features)
    X = np.array([row], dtype=float)
    prob = float(bundle.model.predict_proba(X)[0, 1])
    np.random.seed(42)
    sv = bundle.shap_explainer(X)[0]
    base_value = float(sv.base_values)
    contributions = [
        ShapFeatureContribution(
            feature=feat,
            value=float(row[i]),
            shap_value=float(sv.values[i]),
        )
        for i, feat in enumerate(bundle.features)
    ]
    return ExplainResponse(
        base_value=base_value,
        probability=prob,
        contributions=contributions,
    )
