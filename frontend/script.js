// Backend API Base URL
const API_BASE = "http://localhost:8000";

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
 * Load genres dynamically from GET /genres on startup
 */
async function loadGenres() {
    try {
        genreSelect.disabled = true;
        hideError();
        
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
            `Could not connect to backend at ${API_BASE}/genres. Please ensure the FastAPI server is running.`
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
        const response = await fetch(`${API_BASE}/predict`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                genre: selectedGenre,
                price_usd: priceValue
            })
        });

        const data = await response.json();

        if (!response.ok) {
            let errorDetail = "Failed to calculate prediction.";
            if (data && data.detail) {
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
            showError(`Network Error: Unable to reach backend server at ${API_BASE}. Make sure the FastAPI service is active.`);
        } else {
            showError(err.message || "An unexpected error occurred while predicting playtime.");
        }
    } finally {
        setLoading(false);
    }
}

// Attach event listeners
document.addEventListener("DOMContentLoaded", () => {
    renderBarChart();
    loadGenres();
    
    // Listen for genre dropdown changes to update bar chart highlight in real-time
    genreSelect.addEventListener("change", (e) => {
        highlightGenreInChart(e.target.value);
    });
    
    form.addEventListener("submit", handlePredictSubmit);
});
