from pathlib import Path
import sys

from fastapi.testclient import TestClient

DEPLOY_DIR = Path(__file__).resolve().parents[1]
if str(DEPLOY_DIR) not in sys.path:
    sys.path.insert(0, str(DEPLOY_DIR))

from app.main import app  # noqa: E402

SAMPLE_VALUES = {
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


def test_health():
    with TestClient(app) as client:
        response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"


def test_valid_prediction():
    with TestClient(app) as client:
        response = client.post("/predict", json={"values": SAMPLE_VALUES})
    assert response.status_code == 200
    body = response.json()
    assert body["prediction"] == "malignant"
    assert body["threshold"] == 0.2
    assert body["probability_malignant"] > 0.99


def test_missing_field():
    values = dict(SAMPLE_VALUES)
    values.pop("mean radius")
    with TestClient(app) as client:
        response = client.post("/predict", json={"values": values})
    assert response.status_code == 422


def test_extra_field():
    values = dict(SAMPLE_VALUES)
    values["unknown_feature"] = 1.0
    with TestClient(app) as client:
        response = client.post("/predict", json={"values": values})
    assert response.status_code == 422


def test_negative_value():
    values = dict(SAMPLE_VALUES)
    values["worst area"] = -0.01
    with TestClient(app) as client:
        response = client.post("/predict", json={"values": values})
    assert response.status_code == 422


def test_explain_valid_and_deterministic():
    with TestClient(app) as client:
        r1 = client.post("/explain", json={"values": SAMPLE_VALUES})
        r2 = client.post("/explain", json={"values": SAMPLE_VALUES})
    assert r1.status_code == 200
    assert r2.status_code == 200
    body = r1.json()
    assert body == r2.json()
    assert body["probability"] > 0.99
    assert len(body["contributions"]) == 30
    reconstructed = body["base_value"] + sum(c["shap_value"] for c in body["contributions"])
    assert abs(reconstructed - body["probability"]) < 0.001


def test_reference_endpoints():
    with TestClient(app) as client:
        assert client.get("/features").status_code == 200
        assert client.post("/compare", json={"values": SAMPLE_VALUES}).status_code == 200
        models = client.get("/models")
        assert models.status_code == 200
        mcnemar = models.json()["mcnemar"]
        assert len(mcnemar) == 5
        assert all(r["model"] and r["p_value_cv"] and r["p_value_test"] for r in mcnemar)
        assert client.get("/samples?include_train=true").status_code == 200
        assert client.get("/feature-stats").status_code == 200
        assert client.get("/explain/importance").status_code == 200
        batch = client.post("/predict/batch", json={"patients": [{"values": SAMPLE_VALUES}]})
        assert batch.status_code == 200
        assert len(batch.json()["results"]) == 1
