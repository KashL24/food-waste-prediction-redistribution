from functools import lru_cache
import json
import os

import joblib
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="Food Surplus Prediction API", version="1.0")
HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(HERE, "artifacts", "model.joblib")
METRICS_PATH = os.path.join(HERE, "artifacts", "metrics.json")


class PredictionInput(BaseModel):
    donor_id: int = Field(gt=0)
    day_of_week: int = Field(ge=0, le=6)          # Monday = 0
    month: int = Field(ge=1, le=12)
    food_category: str = "Cooked Food"
    historical_average: float = Field(default=10, ge=0)
    previous_week_surplus: float = Field(default=10, ge=0)


@lru_cache(maxsize=1)
def load_bundle():
    return joblib.load(MODEL_PATH)


@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": os.path.exists(MODEL_PATH)}


@app.get("/model-info")
def model_info():
    if not os.path.exists(METRICS_PATH):
        raise HTTPException(status_code=503, detail="Model not trained.")
    with open(METRICS_PATH) as f:
        return json.load(f)


@app.post("/predict")
def predict(data: PredictionInput):
    if not os.path.exists(MODEL_PATH):
        raise HTTPException(status_code=503, detail="Model not trained. Run generate_demo_data.py and train.py.")
    bundle = load_bundle()
    category_code = bundle["category_map"].get(data.food_category, 0)
    row = [[data.donor_id, data.day_of_week, data.month, category_code,
            data.historical_average, data.previous_week_surplus]]
    value = max(0.0, float(bundle["model"].predict(row)[0]))
    return {"donor_id": data.donor_id, "food_category": data.food_category,
            "predicted_surplus_kg": round(value, 2), "model_name": "RandomForestRegressor",
            "model_version": "1.0", "is_demo_data_model": True}
