import os
from contextlib import asynccontextmanager
from typing import List, Dict, Any
import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Global artifacts loaded at startup
model_artifact: Dict[str, Any] = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load model and genre encoder on startup
    base_dir = os.path.dirname(os.path.abspath(__file__))
    model_path = os.path.join(base_dir, "model.pkl")
    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Model file not found at {model_path}. Run train_model.py first.")
    
    loaded = joblib.load(model_path)
    model_artifact["model"] = loaded["model"]
    model_artifact["genre_columns"] = loaded["genre_columns"]
    model_artifact["feature_names"] = loaded.get("feature_names", loaded["genre_columns"] + ["price_usd"])
    print(f"Loaded model successfully. Supported genres: {model_artifact['genre_columns']}")
    yield
    # Clean up resources if necessary
    model_artifact.clear()

app = FastAPI(
    title="Video Game Playtime Predictor API",
    description="Predicts average playtime hours for video games based on genre and price.",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for frontend integration
origins = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:8000",
    "http://localhost:8000",
    "http://127.0.0.1:3000",
    "http://localhost:3000",
    "*"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class PredictRequest(BaseModel):
    genre: str = Field(..., description="Genre of the game (e.g. RPG, Action, Shooter)")
    price_usd: float = Field(..., ge=0, description="Price in USD (non-negative number)")

class PredictResponse(BaseModel):
    predicted_hours: float = Field(..., description="Estimated playtime in hours")

class GenresResponse(BaseModel):
    genres: List[str] = Field(..., description="List of valid game genres")

class HealthResponse(BaseModel):
    status: str = Field(..., description="Service health status")

@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health():
    """Health check endpoint to confirm the server is running."""
    return {"status": "ok"}

@app.get("/genres", response_model=GenresResponse, tags=["Genres"])
async def get_genres():
    """Returns the list of valid genres matching the model's training data."""
    genre_columns = model_artifact.get("genre_columns", [])
    if not genre_columns:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Genre list not available. Model may not be loaded properly."
        )
    return {"genres": genre_columns}

@app.post("/predict", response_model=PredictResponse, tags=["Prediction"])
async def predict_playtime(request: PredictRequest):
    """Predicts average playtime hours based on genre and price."""
    genre_columns = model_artifact.get("genre_columns", [])
    model = model_artifact.get("model")
    feature_names = model_artifact.get("feature_names", genre_columns + ["price_usd"])
    
    if model is None or not genre_columns:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Model is not loaded."
        )
    
    # 1. Validate genre
    if request.genre not in genre_columns:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid genre '{request.genre}'. Supported genres are: {genre_columns}"
        )
    
    # 2. Validate price_usd
    if request.price_usd < 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Price in USD must be non-negative."
        )
    
    # 3. Build feature vector matching training order exactly
    features_dict = {g: [1.0 if g == request.genre else 0.0] for g in genre_columns}
    features_dict["price_usd"] = [float(request.price_usd)]
    features_df = pd.DataFrame(features_dict, columns=feature_names)
    
    # 4. Predict
    try:
        raw_prediction = model.predict(features_df)
        predicted_hours = max(0.0, round(float(raw_prediction[0]), 1))
        return {"predicted_hours": predicted_hours}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Prediction error: {str(e)}"
        )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
