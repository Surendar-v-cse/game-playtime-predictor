# Video Game Playtime Predictor 🎮

A machine learning web application that predicts average player playtime (in hours) based on a game's **genre** and **price (USD)**.

---

## 🏗️ Project Architecture

```
game-playtime-predictor/
├── data/
│   └── games_small.csv       # Dataset of 184 Steam games
├── backend/
│   ├── main.py               # FastAPI backend with /genres, /predict, /health
│   ├── train_model.py        # Model training and comparison script
│   ├── model.pkl             # Trained Random Forest model & encoder metadata
│   └── requirements.txt      # Pinned backend dependencies
├── frontend/
│   ├── index.html            # Web UI with dynamic genre loading and honesty note
│   ├── style.css             # Modern dark slate gaming-themed stylesheet
│   └── script.js             # Client-side API integration & validation logic
├── PROJECT_SPEC.txt          # Build specification
└── README.md
```

---

## 🚀 Getting Started

### 1. Backend Setup & Run

Navigate to the `backend/` directory, install requirements, and run the server:

```bash
# Install dependencies
pip install -r backend/requirements.txt

# (Optional) Retrain model
python backend/train_model.py

# Start FastAPI server
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

- **API Health Check**: `http://localhost:8000/health`
- **Swagger Docs**: `http://localhost:8000/docs`

### 2. Frontend Setup & Run

Serve the `frontend/` folder with any static web server:

```bash
# Using Python's built-in HTTP server
python -m http.server 5500 --directory frontend
```

Open `http://localhost:5500` in your browser.

---

## 📊 Model Performance Comparison

Trained on 80/20 train/test split of `data/games_small.csv`:

| Model | RMSE | $R^2$ Score |
| :--- | :--- | :--- |
| **Linear Regression** | `72.9411` | `0.3355` |
| **Random Forest Regressor** | **`69.3776`** | **`0.3988`** |

Selected Model: **Random Forest Regressor**
