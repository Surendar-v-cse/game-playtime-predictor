# Video Game Playtime Predictor 🎮

A machine learning web application that predicts average player playtime (in hours) based on a game's **genre** and **price (USD)**. Built with **FastAPI**, **Scikit-Learn** (Random Forest Regressor), and vanilla **HTML/CSS/JS** with support for **API Key Authentication** and 1-click **Render Deployment**.

---

## 🏗️ Project Architecture

```
game-playtime-predictor/
├── data/
│   └── games_small.csv       # Dataset of 184 Steam games
├── backend/
│   ├── main.py               # FastAPI backend (API + Static frontend mount + API key auth)
│   ├── train_model.py        # Model training & comparison pipeline
│   ├── model.pkl             # Trained Random Forest model & encoder metadata
│   └── requirements.txt      # Backend dependencies
├── frontend/
│   ├── index.html            # Web UI with dynamic genre loading and API key support
│   ├── style.css             # Modern dark slate gaming stylesheet
│   └── script.js             # Client-side API integration & validation logic
├── .env.example              # Environment variables template
├── .gitignore                # Git ignore rules for Python & secrets
├── Procfile                  # Process definition for PaaS web services
├── render.yaml               # Render Blueprint (Infrastructure-as-Code)
├── requirements.txt          # Root dependencies for Render deployment
├── PROJECT_SPEC.txt          # Build specification
└── README.md
```

---

## ☁️ Deploy to Render

You can deploy the entire application (FastAPI backend + ML model + static web frontend) as a single free Web Service on [Render](https://render.com).

### Option A: 1-Click Render Blueprint (Recommended)

1. Push your repository to GitHub / GitLab.
2. Log into your [Render Dashboard](https://dashboard.render.com/).
3. Click **New +** > **Blueprint**.
4. Connect your repository — Render will automatically read [`render.yaml`](file:///render.yaml).
5. (Optional) Set your custom `API_KEY` when prompted, or leave blank for open public mode.
6. Click **Apply**. Your app will build and go live at `https://<your-service-name>.onrender.com/`.

---

### Option B: Manual Web Service Setup

If configuring manually on the Render dashboard:

1. Click **New +** > **Web Service**.
2. Select your repository.
3. Configure the following settings:
   - **Name**: `game-playtime-predictor`
   - **Language / Runtime**: `Python 3`
   - **Branch**: `main`
   - **Region**: `Oregon (US West)` (or closest to you)
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path**: `/health`
4. Under **Environment Variables**, add:
   - `PYTHON_VERSION`: `3.11.9`
   - `API_KEY`: *(Optional: set your secret key if you want to secure `/predict`)*
5. Click **Create Web Service**.

---

## 🔐 API Key Authentication

The API supports optional key-based authentication for securing endpoints:

- **Public Mode (Default)**: If `API_KEY` is not set on the server, all requests to `/predict` are open.
- **Protected Mode**: When `API_KEY` is set (via `.env` or Render environment variables), requests to `POST /predict` must include the `X-API-Key` header.

### Example API Request (Protected Mode)

```bash
curl -X POST "https://<your-app>.onrender.com/predict" \
     -H "Content-Type: application/json" \
     -H "X-API-Key: your_secret_api_key_here" \
     -d '{"genre": "RPG", "price_usd": 29.99}'
```

Response:
```json
{
  "predicted_hours": 158.1
}
```

---

## 🚀 Local Development

### 1. Backend Setup & Run

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. (Optional) Configure environment variables
copy .env.example .env

# 3. (Optional) Retrain model
python backend/train_model.py

# 4. Start unified server (serves both API and Web UI)
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

- **Web UI**: Open `http://localhost:8000/` in your browser.
- **API Health Check**: `http://localhost:8000/health`
- **Interactive Swagger Docs**: `http://localhost:8000/docs`

---

## 📊 Model Performance Comparison

Trained on 80/20 train/test split of `data/games_small.csv`:

| Model | RMSE | $R^2$ Score | Status |
| :--- | :--- | :--- | :--- |
| **Linear Regression** | `72.9411` | `0.3355` | Baseline |
| **Random Forest Regressor** | **`69.3776`** | **`0.3988`** | **Selected Model** |
