import os
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_squared_error, r2_score
import joblib

def main():
    # Load dataset
    base_dir = os.path.dirname(os.path.abspath(__file__))
    data_path = os.path.join(base_dir, "..", "data", "games_small.csv")
    if not os.path.exists(data_path):
        data_path = os.path.join("data", "games_small.csv")
    
    print(f"Loading dataset from: {data_path}")
    df = pd.read_csv(data_path)
    print(f"Dataset loaded: {len(df)} rows, {len(df.columns)} columns")
    
    # One-hot encode the genre column
    unique_genres = sorted(df['genre'].unique().tolist())
    genre_dummies = pd.get_dummies(df['genre'], dtype=float)
    genre_dummies = genre_dummies.reindex(columns=unique_genres, fill_value=0.0)
    genre_columns = list(genre_dummies.columns)
    
    # Feature matrix X (genre one-hot encoded + price_usd) and target y
    X = pd.concat([genre_dummies, df[['price_usd']]], axis=1)
    y = df['avg_playtime_hours']
    
    print(f"One-hot encoded genre columns ({len(genre_columns)}): {genre_columns}")
    print(f"All feature columns ({len(X.columns)}): {list(X.columns)}")
    
    # 80/20 train/test split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    
    # Train Linear Regression baseline
    lr_model = LinearRegression()
    lr_model.fit(X_train, y_train)
    lr_pred = lr_model.predict(X_test)
    lr_rmse = float(np.sqrt(mean_squared_error(y_test, lr_pred)))
    lr_r2 = float(r2_score(y_test, lr_pred))
    
    # Train Random Forest Regressor
    rf_model = RandomForestRegressor(n_estimators=100, random_state=42)
    rf_model.fit(X_train, y_train)
    rf_pred = rf_model.predict(X_test)
    rf_rmse = float(np.sqrt(mean_squared_error(y_test, rf_pred)))
    rf_r2 = float(r2_score(y_test, rf_pred))
    
    print("\n" + "="*45)
    print("MODEL EVALUATION COMPARISON (80/20 Train/Test Split)")
    print("="*45)
    print(f"1. Linear Regression:")
    print(f"   - RMSE: {lr_rmse:.4f}")
    print(f"   - R²:   {lr_r2:.4f}")
    print(f"2. Random Forest Regressor:")
    print(f"   - RMSE: {rf_rmse:.4f}")
    print(f"   - R²:   {rf_r2:.4f}")
    print("="*45)
    
    # Select better performing model (higher R² / lower RMSE)
    if rf_r2 > lr_r2:
        best_name = "Random Forest Regressor"
        best_model = rf_model
        best_rmse = rf_rmse
        best_r2 = rf_r2
    else:
        best_name = "Linear Regression"
        best_model = lr_model
        best_rmse = lr_rmse
        best_r2 = lr_r2
        
    print(f"\nBest Performing Model: {best_name} (RMSE: {best_rmse:.4f}, R²: {best_r2:.4f})")
    
    # Save model and genre_columns to backend/model.pkl
    output_path = os.path.join(base_dir, "model.pkl")
    model_artifact = {
        "model": best_model,
        "genre_columns": genre_columns,
        "feature_names": list(X.columns),
        "model_name": best_name,
        "rmse": best_rmse,
        "r2": best_r2
    }
    joblib.dump(model_artifact, output_path)
    print(f"Saved model package to: {output_path}")

if __name__ == "__main__":
    main()
