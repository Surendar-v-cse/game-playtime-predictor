// Dynamic Backend API Base URL
// When served through FastAPI (Render or localhost:8000), use relative path ""
// Fallback to "http://localhost:8000" if opened via standalone static server (e.g. port 5500) or file://
const API_BASE = (window.location.protocol === "file:" || window.location.port === "5500" || window.location.port === "3000")
    ? "http://localhost:8000"
    : "";

// Benchmark Dataset Averages from data/games_small.csv (184 games)
const GENRE_BENCHMARKS = [
    { genre: "Strategy", hours: 225.6, count: 9 },
    { genre: "Simulation", hours: 134.4, count: 25 },
    { genre: "Survival", hours: 122.4, count: 17 },
    { genre: "RPG", hours: 116.9, count: 34 },
    { genre: "Sports", hours: 116.4, count: 7 },
    { genre: "Shooter", hours: 103.0, count: 25 },
    { genre: "Racing", hours: 76.2, count: 8 },
    { genre: "Action", hours: 50.8, count: 38 },
    { genre: "Adventure", hours: 18.2, count: 21 }
];

// Maximum value for scaling bar chart widths (Strategy max is ~225.6)
const MAX_CHART_HOURS = 240.0;

// DOM Elements
const genreSelect = document.getElementById("genre-select");
const priceInput = document.getElementById("price-input");
const apiKeyInput = document.getElementById("api-key-input");
const form = document.getElementById("prediction-form");
const predictBtn = document.getElementById("predict-btn");
const btnText = predictBtn.querySelector(".btn-text");
const btnSpinner = predictBtn.querySelector(".btn-spinner");

const resultContainer = document.getElementById("result-container");
const predictedHoursEl = document.getElementById("predicted-hours");
const resultSummaryEl = document.getElementById("result-summary");

const errorAlert = document.getElementById("error-alert");
const errorMessageEl = document.getElementById("error-message");
const barChartContainer = document.getElementById("genre-bar-chart");
const backendStatusText = document.getElementById("backend-status-text");

/**
 * Load saved API key from localStorage if available
 */
function initApiKey() {
    if (apiKeyInput) {
        const savedKey = localStorage.getItem("game_predictor_api_key");
        if (savedKey) {
            apiKeyInput.value = savedKey;
        }
        apiKeyInput.addEventListener("input", (e) => {
            const val = e.target.value.trim();
            if (val) {
                localStorage.setItem("game_predictor_api_key", val);
            } else {
                localStorage.removeItem("game_predictor_api_key");
            }
        });
    }
}

/**
 * Show error alert with a customized message
 */
function showError(message) {
    errorMessageEl.textContent = message;
    errorAlert.classList.remove("hidden");
}

/**
 * Hide error alert
 */
function hideError() {
    errorAlert.classList.add("hidden");
    errorMessageEl.textContent = "";
}

/**
 * Show prediction results
 */
function showResult(hours, genre, price) {
    predictedHoursEl.textContent = hours;
    const formattedPrice = price === 0 ? "Free-to-play" : `$${price}`;
    resultSummaryEl.textContent = `Estimated playtime for a ${formattedPrice} ${genre} game`;
    resultContainer.classList.remove("hidden");
    
    // Highlight corresponding genre in the bar chart
    highlightGenreInChart(genre);
}

function hideResult() {
    resultContainer.classList.add("hidden");
}

/**
 * Set loading state on the predict button
 */
function setLoading(isLoading) {
    if (isLoading) {
        predictBtn.disabled = true;
        btnText.textContent = "Calculating...";
        btnSpinner.classList.remove("hidden");
    } else {
        predictBtn.disabled = false;
        btnText.textContent = "Predict Playtime";
        btnSpinner.classList.add("hidden");
    }
}

/**
 * Render the average playtime bar chart
 */
function renderBarChart() {
    if (!barChartContainer) return;
    
    barChartContainer.innerHTML = "";
    
    GENRE_BENCHMARKS.forEach(item => {
        const percentage = Math.min(100, Math.round((item.hours / MAX_CHART_HOURS) * 100));
        
        const row = document.createElement("div");
        row.className = "bar-row";
        row.dataset.genre = item.genre;
        row.setAttribute("title", `Click to select ${item.genre} (${item.count} games in dataset)`);
        
        row.innerHTML = `
            <div class="bar-meta">
                <span class="bar-label">${item.genre}</span>
                <span class="bar-value">${item.hours} hrs <small style="color:var(--text-subtle);font-size:0.75rem;">(avg)</small></span>
            </div>
            <div class="bar-track">
                <div class="bar-fill" style="width: 0%;" data-target-width="${percentage}%"></div>
            </div>
        `;
        
        // Interactive: Clicking a bar selects the genre in the form
        row.addEventListener("click", () => {
            if (genreSelect && !genreSelect.disabled) {
                genreSelect.value = item.genre;
                highlightGenreInChart(item.genre);
            }
        });
        
        barChartContainer.appendChild(row);
    });
    
    // Trigger smooth width transition after DOM render
    setTimeout(() => {
        const fills = barChartContainer.querySelectorAll(".bar-fill");
        fills.forEach(fill => {
            fill.style.width = fill.getAttribute("data-target-width");
        });
    }, 100);
}

/**
 * Highlights a genre row in the bar chart
 */
function highlightGenreInChart(genre) {
    if (!barChartContainer) return;
    
    const rows = barChartContainer.querySelectorAll(".bar-row");
    rows.forEach(row => {
        if (row.dataset.genre.toLowerCase() === (genre || "").toLowerCase()) {
            row.classList.add("active");
            row.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } else {
            row.classList.remove("active");
        }
    });
}

/**
 * Load health status and genres dynamically from backend on startup
 */
async function loadGenresAndHealth() {
    try {
        genreSelect.disabled = true;
        hideError();
        
        // 1. Health probe
        try {
            const healthRes = await fetch(`${API_BASE}/health`);
            if (healthRes.ok) {
                const healthData = await healthRes.json();
                if (backendStatusText) {
                    const authTag = healthData.api_key_required ? " (API Key Protected)" : " (Connected)";
                    backendStatusText.innerHTML = `Backend: <code>${API_BASE || window.location.origin}</code>${authTag}`;
                }
            }
        } catch {
            if (backendStatusText) {
                backendStatusText.innerHTML = `Backend: <code>${API_BASE || window.location.origin}</code> (Offline)`;
            }
        }
        
        // 2. Fetch genres
        const response = await fetch(`${API_BASE}/genres`);
        if (!response.ok) {
            throw new Error(`Server returned ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        const genres = data.genres || [];
        
        if (!Array.isArray(genres) || genres.length === 0) {
            throw new Error("No genres returned from the backend.");
        }
        
        // Clear placeholder and populate genres
        genreSelect.innerHTML = "";
        genres.forEach((genre, index) => {
            const option = document.createElement("option");
            option.value = genre;
            option.textContent = genre;
            if (index === 0) {
                option.selected = true; // Sensible default
            }
            genreSelect.appendChild(option);
        });
        
        genreSelect.disabled = false;
        
        // Highlight initially selected genre in chart
        if (genres.length > 0) {
            highlightGenreInChart(genres[0]);
        }
    } catch (err) {
        genreSelect.innerHTML = '<option value="" disabled selected>Failed to load genres</option>';
        genreSelect.disabled = true;
        showError(
            `Could not connect to backend at ${API_BASE || window.location.origin}/genres. Please ensure the FastAPI server is running.`
        );
    }
}

/**
 * Handle form submission for playtime prediction
 */
async function handlePredictSubmit(event) {
    event.preventDefault();
    hideError();
    hideResult();

    const selectedGenre = genreSelect.value;
    const priceValue = parseFloat(priceInput.value);
    const apiKey = apiKeyInput ? apiKeyInput.value.trim() : "";

    // Client-side validation
    if (!selectedGenre) {
        showError("Please select a game genre.");
        return;
    }

    if (isNaN(priceValue) || priceValue < 0) {
        showError("Please enter a valid non-negative price (USD).");
        return;
    }

    setLoading(true);

    try {
        const headers = {
            "Content-Type": "application/json"
        };
        if (apiKey) {
            headers["X-API-Key"] = apiKey;
        }

        const response = await fetch(`${API_BASE}/predict`, {
            method: "POST",
            headers: headers,
            body: JSON.stringify({
                genre: selectedGenre,
                price_usd: priceValue
            })
        });

        const data = await response.json();

        if (!response.ok) {
            let errorDetail = "Failed to calculate prediction.";
            if (response.status === 401) {
                errorDetail = "Unauthorized: A valid API Key is required to use this endpoint. Please enter your X-API-Key.";
            } else if (data && data.detail) {
                if (Array.isArray(data.detail)) {
                    errorDetail = data.detail.map(d => d.msg || JSON.stringify(d)).join(", ");
                } else {
                    errorDetail = data.detail;
                }
            }
            throw new Error(errorDetail);
        }

        // Successfully received prediction
        const hours = data.predicted_hours;
        showResult(hours, selectedGenre, priceValue);
    } catch (err) {
        if (err.name === "TypeError" && err.message.includes("fetch")) {
            showError(`Network Error: Unable to reach backend server at ${API_BASE || window.location.origin}. Make sure the FastAPI service is active.`);
        } else {
            showError(err.message || "An unexpected error occurred while predicting playtime.");
        }
    } finally {
        setLoading(false);
    }
}

// Attach event listeners
document.addEventListener("DOMContentLoaded", () => {
    initApiKey();
    renderBarChart();
    loadGenresAndHealth();
    
    // Listen for genre dropdown changes to update bar chart highlight in real-time
    genreSelect.addEventListener("change", (e) => {
        highlightGenreInChart(e.target.value);
    });
    
    form.addEventListener("submit", handlePredictSubmit);
});
