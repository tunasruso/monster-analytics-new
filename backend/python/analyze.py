import sys
print("PYTHON SCRIPT STARTED", file=sys.stderr)
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
from pathlib import Path
import json
import os
import sys
import argparse
import warnings

# Suppress warnings
warnings.filterwarnings("ignore")

def ensure_directory(path):
    Path(path).mkdir(parents=True, exist_ok=True)

def analyze_csv(file_path, output_dir, job_id):
    """
    Analyzes a CSV file, generates visualizations saved to output_dir, 
    and returns a summary JSON.
    """
    try:
        # Try reading with robust settings
        try:
            df = pd.read_csv(file_path, on_bad_lines='skip', engine='python', sep=None)
        except:
            # Fallback to default if auto-detection fails
            df = pd.read_csv(file_path, on_bad_lines='skip')

        # DATA CLEANING: Handle Russian numeric formats (e.g. "1 000,00" or "50,00")
        # Iterate over object columns and try to convert them to numeric
        for col in df.select_dtypes(include=['object']).columns:
            try:
                # 1. Start with copy
                cleaned = df[col].astype(str)
                # 2. Check if it looks numeric-ish (digits, spaces, commas, dots)
                # If column is text (like names), this cleaning might be aggressive, so be careful?
                # Best approach: try to clean and convert. If > 80% are valid numbers, assume it's numeric.
                
                # Remove spaces (thousands separator)
                cleaned = cleaned.str.replace(r'\s+', '', regex=True)
                # Replace comma with dot
                cleaned = cleaned.str.replace(',', '.')
                
                # Attempt conversion
                converted = pd.to_numeric(cleaned, errors='coerce')
                
                # Check how many became NaN (that weren't before)
                # If we have a lot of NaNs now, maybe it wasn't numeric.
                # But "1 000,00" -> 1000.0 is valid.
                # "Name" -> NaN
                
                non_na_count = converted.notna().sum()
                if non_na_count > 0 and (non_na_count / len(df)) > 0.5: # If >50% are numbers, convert
                    df[col] = converted
            except Exception:
                pass

    except Exception as e:
        return {
            "error": f"Failed to read CSV: {str(e)}",
            "summary_text": "",
            "charts": []
        }

    summary_lines = []
    charts_created = []

    # Ensure output directory exists
    job_dir = Path(output_dir) / job_id
    ensure_directory(job_dir)
    
    # Relative path for frontend/serving
    # Assuming output_dir is mapped to public/uploads
    # We want valid URLs/paths for the frontend. 
    # Let's return the filename and let backend handle full path, 
    # OR return the relative path from the upload root.
    # User asked for: "/uploads/jobId/chart1.png"
    # So we should match that structure.
    
    def get_public_url(filename):
        return f"/uploads/{job_id}/{filename}"

    # --- ANALYSIS LOGIC (Adapted from original) ---

    # Basic Info
    summary_lines.append(f"Строк: {df.shape[0]:,} | Столбцов: {df.shape[1]}")
    summary_lines.append(f"Столбцы: {', '.join(df.columns.tolist())}")

    # Data Types
    summary_lines.append("\nТИПЫ ДАННЫХ:")
    for col, dtype in df.dtypes.items():
        summary_lines.append(f"• {col}: {dtype}")

    # Numeric Analysis
    numeric_cols = df.select_dtypes(include='number').columns.tolist()
    if numeric_cols:
        summary_lines.append("\nЧИСЛОВЫЕ ПОКАЗАТЕЛИ:")
        desc = df[numeric_cols].describe()
        summary_lines.append(desc.to_string())

        # Correlation Heatmap
        if len(numeric_cols) > 1:
            plt.figure(figsize=(10, 8))
            corr_matrix = df[numeric_cols].corr()
            sns.heatmap(corr_matrix, annot=True, cmap='coolwarm', center=0, square=True)
            plt.title('Тепловая карта корреляции')
            plt.tight_layout()
            
            filename = 'correlation_heatmap.png'
            save_path = job_dir / filename
            plt.savefig(save_path, dpi=150)
            plt.close()
            charts_created.append(get_public_url(filename))

    # Categorical Analysis
    categorical_cols = df.select_dtypes(include=['object']).columns.tolist()
    categorical_cols = [c for c in categorical_cols if 'id' not in c.lower()]

    if categorical_cols:
        summary_lines.append("\nКАТЕГОРИАЛЬНЫЕ ДАННЫЕ:")
        for col in categorical_cols[:5]:
            val_counts = df[col].value_counts().head(5)
            top_vals = ", ".join([f"{k} ({v})" for k, v in val_counts.items()])
            summary_lines.append(f"• {col}: {top_vals}")

    # Time Series Analysis
    date_cols = [c for c in df.columns if 'date' in c.lower() or 'time' in c.lower()]
    if date_cols and numeric_cols:
        date_col = date_cols[0]
        try:
            df[date_col] = pd.to_datetime(df[date_col], errors='coerce')
            summary_lines.append(f"\nВРЕМЕННОЙ ПЕРИОД: {df[date_col].min()} to {df[date_col].max()}")
            
            plt.figure(figsize=(12, 6))
            daily_data = df.groupby(date_col)[numeric_cols[0]].mean() # Plot first numeric col
            daily_data.plot(linewidth=2)
            plt.title(f'Динамика {numeric_cols[0]}')
            plt.tight_layout()
            
            filename = 'time_series.png'
            save_path = job_dir / filename
            plt.savefig(save_path, dpi=150)
            plt.close()
            charts_created.append(get_public_url(filename))
        except Exception:
            pass

    # Distributions
    if numeric_cols:
        filename = 'distributions.png'
        # Simple Histograms (first 4)
        n_cols = min(4, len(numeric_cols))
        fig, axes = plt.subplots(1, n_cols, figsize=(5*n_cols, 4))
        if n_cols == 1: axes = [axes]
        
        for i, col in enumerate(numeric_cols[:4]):
            axes[i].hist(df[col].dropna(), bins=20, edgecolor='black', alpha=0.7)
            axes[i].set_title(col)
        
        plt.tight_layout()
        save_path = job_dir / filename
        plt.savefig(save_path, dpi=150)
        plt.close()
        charts_created.append(get_public_url(filename))

    summary_text = "\n".join(summary_lines)
    
    return {
        "summary_text": summary_text,
        "charts": charts_created
    }

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Analyze CSV and generate charts.")
    parser.add_argument("file_path", help="Path to input CSV file")
    parser.add_argument("output_dir", help="Directory where uploads/jobId folders are located")
    parser.add_argument("job_id", help="Unique Job ID")
    
    args = parser.parse_args()
    
    result = analyze_csv(args.file_path, args.output_dir, args.job_id)
    print(json.dumps(result, ensure_ascii=False))
