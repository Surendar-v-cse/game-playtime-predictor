import os
from contextlib import asynccontextmanager
from typing import List, Dict, Any, Optional
import joblib
import pandas as pd
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Security, status, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import APIKeyHeader
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

# Load environment variables from .env file (if present)
_base_dir = os.path.dirname(os.path.abspath(__file__))
_root_dir = os.path.dirname(_base_dir)
load_dotenv(os.path.join(_root_dir, ".env"))
load_dotenv(os.path.join(_base_dir, ".env"))
load_dotenv()

# Global artifacts loaded at startup
model_artifact: Dict[str, Any] = {}

# API Key Header definition for OpenAPI docs and security
API_KEY_HEADER = APIKeyHeader(name="X-API-Key", auto_error=False)

def verify_api_key(api_key: Optional[str] = Security(API_KEY_HEADER)) -> bool:
    """
    Validates API key passed via 'X-API-Key' header.
    If the server's API_KEY environment variable is not configured, access is open.
    If API_KEY is set, the request must include the matching X-API-Key header.
    """
    configured_key = os.environ.get("API_KEY", "").strip()
    if not configured_key:
        return True  # Open access mode when no API_KEY is set
    
    if not api_key or api_key.strip() != configured_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing API key. Please provide a valid 'X-API-Key' header.",
            headers={"WWW-Authenticate": "ApiKey"}
        )
    return True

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
    
    api_key_status = "Enabled (Protected)" if os.environ.get("API_KEY", "").strip() else "Disabled (Public)"
    print(f"Loaded model successfully. Supported genres: {model_artifact['genre_columns']}")
    print(f"API Key Authentication: {api_key_status}")
    yield
    # Clean up resources if necessary
    model_artifact.clear()

app = FastAPI(
    title="Video Game Playtime Predictor API",
    description="Predicts average playtime hours for video games based on genre and price. Supports optional API Key authentication.",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for cross-origin requests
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
    api_key_required: bool = Field(..., description="Indicates if API Key authentication is active")

@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health():
    """Health check endpoint to confirm the server is running (used by Render health checks)."""
    is_protected = bool(os.environ.get("API_KEY", "").strip())
    return {
        "status": "ok",
        "api_key_required": is_protected
    }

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
async def predict_playtime(
    request: PredictRequest,
    _authenticated: bool = Depends(verify_api_key)
):
    """
    Predicts average playtime hours based on genre and price.
    Protected by 'X-API-Key' header when API_KEY environment variable is configured.
    """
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
            status_code=422,
            detail=f"Invalid genre '{request.genre}'. Supported genres are: {genre_columns}"
        )
    
    # 2. Validate price_usd
    if request.price_usd < 0:
        raise HTTPException(
            status_code=422,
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

# Mount frontend directory for unified static web serving on Render / production
backend_dir = os.path.dirname(os.path.abspath(__file__))
root_dir = os.path.dirname(backend_dir)
frontend_dir = os.path.join(root_dir, "frontend")

if os.path.exists(frontend_dir):
    app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")

if __name__ == "__main__":
    import uvicorn
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", 8000))
    app_import = "backend.main:app" if os.path.exists("backend") else "main:app"
    uvicorn.run(app_import, host=host, port=port, reload=True)
