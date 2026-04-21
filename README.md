# 📊 DataViz Pro — Data Analytics & Management Dashboard

A premium, interactive web dashboard for visualizing **Automobile Sales** data and **D-8 International Trade** forecasts with full data management capabilities.

![Python](https://img.shields.io/badge/Python-3.8+-blue) ![Chart.js](https://img.shields.io/badge/Chart.js-4.4.7-orange) ![License](https://img.shields.io/badge/License-MIT-green)

---

## 🚀 Quick Start

### Prerequisites
- **Python 3.8+** (for data conversion & local server)
- **pandas** library (`pip install pandas`)
- A modern web browser (Chrome, Firefox, Edge)

### Step 1: Install dependencies
```bash
pip install pandas
```

### Step 2: Convert trade data (XLS → CSV)
```bash
cd g:\Ostad\sum
python convert_xls.py
```
This reads the `.xls` files from `ismData17/` and creates clean CSV files in the `data/` folder.

### Step 3: Start the local server
```bash
python -m http.server 8080
```

### Step 4: Open the dashboard
Open your browser and go to:
```
http://localhost:8080
```

---

## 📁 Folder Structure

```
sum/
├── index.html              # Dashboard UI (5 sections, 22+ charts)
├── index.css               # Premium dark glassmorphism theme
├── app.js                  # Core logic — dynamic data loading, charts, CRUD
├── automobile_sales.csv    # Automobile sales dataset
├── convert_xls.py          # Python script to convert XLS → CSV
├── README.md               # This file
│
├── data/                   # Generated CSV files (from convert_xls.py)
│   ├── d8_bilateral_trade.csv
│   ├── d8_oic_trade.csv
│   ├── exporters_all_products.csv
│   ├── oic_supply_markets.csv
│   └── gcc_oic_supply.csv
│
├── ismData17/              # Raw trade data files (from Trade Map)
│   ├── Trade_Map_-_Bilateral_trade_...D-8...D-8.xls
│   ├── Trade_Map_-_Bilateral_trade_...D-8...OIC.xls
│   ├── Trade_Map_-_List_of_exporters_...(1).xls
│   ├── Trade_Map_-_List_of_supplying_markets_...OIC...xls
│   ├── Trade_Map_-_List_of_supplying_markets_...GCC...xls
│   └── ... (additional .doc reference files)
│
├── Ism_sample_work/        # Reference Python scripts (gravity model, etc.)
├── sampleDesbodcode.ipynb  # Sample Dash dashboard reference
└── sampledeshboard1.ipynb  # Sample wildfire dashboard reference
```

---

## 📋 Dashboard Features

### 🏠 Overview
- 6 KPI summary cards across all datasets
- Sales distribution, trade top 5, trend line, trade polar chart
- Live activity log tracking all user actions

### 🚗 Automobile Sales Analytics
- 6 KPI cards (total, avg, peak, lowest sales + ad spend + unemployment)
- 7 interactive charts: line, bar, doughnut, scatter, radar, yearly, recession comparison
- Filters: vehicle type, recession period, year

### 🌍 D-8 Trade Forecast (Gravity Model 2030)
- 4 KPI cards with tariff scenario projections
- 7 charts: historical, forecast, composition, trend, YoY growth, radar, sensitivity
- Gravity model: `X_new = X_base × e^(−τ × ΔT)`

### 📋 Data Management
- Full CRUD: Add, Edit, Duplicate, Delete records
- Bulk select & delete with confirmation dialog
- Pagination (5/10/25/50 rows per page)
- Search, sort (click column headers), filter
- CSV & JSON export
- CSV import (upload new data files)
- Toast notifications for all actions

### 📑 Summary Reports
- Stacked bar (sales by year × type)
- Correlation scatter (ad spend → sales)
- Unemployment comparison (recession vs normal)
- Polar area (vehicle market share)

---

## 🔧 Technical Details

| Component | Technology |
|-----------|-----------|
| Frontend  | HTML5, CSS3, JavaScript (vanilla) |
| Charts    | Chart.js 4.4.7 (CDN) |
| Font      | Inter (Google Fonts) |
| Data      | CSV files loaded via `fetch()` |
| Server    | Python `http.server` (dev) |
| Styling   | Dark glassmorphism, CSS variables |

### Data Pipeline
```
ismData17/*.xls  →  convert_xls.py  →  data/*.csv  →  app.js (fetch)  →  Chart.js
```

---

## ❓ Troubleshooting

| Issue | Solution |
|-------|----------|
| Charts don't load | Make sure you ran `python convert_xls.py` first |
| "Failed to fetch" errors | Must use `python -m http.server`, not open HTML directly |
| pandas not found | Run `pip install pandas` |
| Port 8080 in use | Use another port: `python -m http.server 3000` |
| XLS conversion fails | The `.xls` files are HTML tables — ensure they exist in `ismData17/` |

---

## 📄 License

This project is for educational and analytical purposes.
