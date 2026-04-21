# -*- coding: utf-8 -*-
"""
DataViz Pro — XLS to CSV Converter
===================================
Converts Trade Map .xls files (HTML-table format) into clean CSV files
that the dashboard can load via fetch().

Usage:
    cd g:\\Ostad\\sum        (or wherever this folder is)
    pip install pandas      (one-time setup)
    python convert_xls.py

Output:
    data/d8_bilateral_trade.csv
    data/d8_oic_trade.csv
    data/exporters_all_products.csv
    data/oic_supply_markets.csv
    data/gcc_oic_supply.csv
"""

import pandas as pd
import os
import sys
import io

# Fix Windows console encoding
if sys.stdout.encoding and sys.stdout.encoding.lower() != 'utf-8':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

# Use the directory where this script lives as the base
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
XLS_DIR = os.path.join(BASE_DIR, 'ismData17')
OUT_DIR = os.path.join(BASE_DIR, 'data')

os.makedirs(OUT_DIR, exist_ok=True)

print("=" * 50)
print("DataViz Pro — XLS to CSV Converter")
print("=" * 50)
print(f"Source: {XLS_DIR}")
print(f"Output: {OUT_DIR}")
print()

success_count = 0
error_count = 0


def convert_bilateral(filename, out_name, col_prefix):
    """Convert bilateral trade XLS to CSV."""
    global success_count, error_count
    path = os.path.join(XLS_DIR, filename)
    if not os.path.exists(path):
        print(f"  [SKIP] {filename} not found")
        error_count += 1
        return

    try:
        dfs = pd.read_html(path)
        df = dfs[3]
        df.columns = [
            'Product_Code', 'Product_Label',
            f'{col_prefix}_Export_2022', f'{col_prefix}_Export_2023', f'{col_prefix}_Export_2024',
            'drop1',
            f'{col_prefix}_Import_2022', f'{col_prefix}_Import_2023', f'{col_prefix}_Import_2024',
            'drop2',
            'World_Export_2022', 'World_Export_2023', 'World_Export_2024'
        ]
        df = df.iloc[2:].reset_index(drop=True)
        df = df.drop(columns=['drop1', 'drop2'])
        df['Product_Code'] = df['Product_Code'].astype(str).str.strip("'")
        for c in df.columns[2:]:
            df[c] = pd.to_numeric(df[c], errors='coerce')

        out_path = os.path.join(OUT_DIR, out_name)
        df.to_csv(out_path, index=False)
        print(f"  [OK] {out_name}: {len(df)} rows")
        success_count += 1
    except Exception as e:
        print(f"  [ERR] {out_name}: {e}")
        error_count += 1


def convert_list(filename, out_name):
    """Convert exporter/supplier list XLS to CSV."""
    global success_count, error_count
    path = os.path.join(XLS_DIR, filename)
    if not os.path.exists(path):
        print(f"  [SKIP] {filename} not found")
        error_count += 1
        return

    try:
        dfs = pd.read_html(path)
        df = dfs[3]
        out_path = os.path.join(OUT_DIR, out_name)
        df.to_csv(out_path, index=False)
        print(f"  [OK] {out_name}: {len(df)} rows")
        success_count += 1
    except Exception as e:
        print(f"  [ERR] {out_name}: {e}")
        error_count += 1


# ── Convert all files ──
print("Converting bilateral trade files...")
convert_bilateral(
    'Trade_Map_-_Bilateral_trade_between_Developing_-_8_(D-8)_and_Developing_-_8_(D-8).xls',
    'd8_bilateral_trade.csv', 'D8'
)
convert_bilateral(
    'Trade_Map_-_Bilateral_trade_between_Developing_-_8_(D-8)_and_Organization_of_the_Islamic_Cooperation_(OIC).xls',
    'd8_oic_trade.csv', 'D8_OIC'
)

print("\nConverting exporter/supplier lists...")
convert_list(
    'Trade_Map_-_List_of_exporters_for_the_selected_product_(All_products) (1).xls',
    'exporters_all_products.csv'
)
convert_list(
    'Trade_Map_-_List_of_supplying_markets_in_Organization_of_the_Islamic_Cooperation_(OIC)_for_the_product_imported_by_Organization_of_the_Islamic_Cooperation_(OIC).xls',
    'oic_supply_markets.csv'
)
convert_list(
    'Trade_Map_-_List_of_supplying_markets_in_Gulf_Cooperation_Council_(GCC)_for_the_product_imported_by_Organization_of_the_Islamic_Cooperation_(OIC).xls',
    'gcc_oic_supply.csv'
)

# ── Summary ──
print()
print("=" * 50)
print(f"Done!  {success_count} converted OK  |  {error_count} errors")
print(f"CSV files saved to: {OUT_DIR}")
print()
print("Next step: run 'python -m http.server 8080'")
print("Then open http://localhost:8080 in your browser")
print("=" * 50)
