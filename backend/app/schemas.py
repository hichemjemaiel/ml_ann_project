import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

# First malignant row from data/wdbc.data (ID 842302) for OpenAPI docs
EXAMPLE_VALUES: dict[str, float] = {
    "mean radius": 17.99,
    "mean texture": 10.38,
    "mean perimeter": 122.8,
    "mean area": 1001.0,
    "mean smoothness": 0.1184,
    "mean compactness": 0.2776,
    "mean concavity": 0.3001,
    "mean concave points": 0.1471,
    "mean symmetry": 0.2419,
    "mean fractal dimension": 0.07871,
    "radius error": 1.095,
    "texture error": 0.9053,
    "perimeter error": 8.589,
    "area error": 153.4,
    "smoothness error": 0.006399,
    "compactness error": 0.04904,
    "concavity error": 0.05373,
    "concave points error": 0.01587,
    "symmetry error": 0.03003,
    "fractal dimension error": 0.006193,
    "worst radius": 25.38,
    "worst texture": 17.33,
    "worst perimeter": 184.6,
    "worst area": 2019.0,
    "worst smoothness": 0.1622,
    "worst compactness": 0.6656,
    "worst concavity": 0.7119,
    "worst concave points": 0.2654,
    "worst symmetry": 0.4601,
    "worst fractal dimension": 0.1189,
}


class HealthResponse(BaseModel):
    status: Literal["ok"]
    n_features: int
    threshold: float


class FeaturesResponse(BaseModel):
    features: list[str]


class PredictRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={"example": {"values": EXAMPLE_VALUES}}
    )

    values: dict[str, float] = Field(
        ...,
        description="Mapping of all 30 WDBC feature names to non-negative finite floats.",
    )

    @field_validator("values")
    @classmethod
    def check_finite_and_non_negative(cls, v: dict[str, float]) -> dict[str, float]:
        for name, val in v.items():
            if isinstance(val, bool) or not isinstance(val, (int, float)):
                raise ValueError(f"Feature '{name}' must be a number.")
            if not math.isfinite(val):
                raise ValueError(f"Feature '{name}' must be finite (no NaN or Inf).")
            if val < 0:
                raise ValueError(f"Feature '{name}' must be non-negative (got {val}).")
        return v


class PredictResponse(BaseModel):
    probability_malignant: float
    threshold: float
    prediction: Literal["malignant", "benign"]
    disclaimer: str = "Educational project, not for clinical use."


class BatchPredictRequest(BaseModel):
    patients: list[PredictRequest] = Field(..., min_length=1, max_length=200)


class BatchPredictResponse(BaseModel):
    results: list[PredictResponse]


class CompareModelResult(BaseModel):
    name: str
    probability_malignant: float
    threshold: float
    prediction: Literal["malignant", "benign"]


class CompareResponse(BaseModel):
    results: list[CompareModelResult]
    disclaimer: str = "Educational project, not for clinical use."


class ShapFeatureContribution(BaseModel):
    feature: str
    value: float
    shap_value: float


class ExplainResponse(BaseModel):
    base_value: float
    probability: float
    contributions: list[ShapFeatureContribution]
    disclaimer: str = "Educational project, not for clinical use."
