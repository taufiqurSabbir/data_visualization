# gravity_model_trade_forecast.py - Updated with fixed plotting code

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from datetime import datetime
import warnings
warnings.filterwarnings('ignore')

# Set display options
pd.set_option('display.max_columns', None)
pd.set_option('display.width', 1000)
pd.set_option('display.float_format', '{:,.2f}'.format)

# Custom styling for plots
plt.style.use('seaborn-v0_8-darkgrid')
sns.set_palette("husl")

class TradeDataParser:
    """Parser for trade data in the provided format"""
    
    @staticmethod
    def parse_d8_d8_trade(content):
        """Parse D-8 to D-8 trade data"""
        lines = content.strip().split('\n')
        data = []
        
        # Find where data starts (after the product header)
        start_line = 0
        for i, line in enumerate(lines):
            if 'Product codeProduct label' in line:
                start_line = i + 1
                break
        
        # Parse data lines
        for line in lines[start_line:]:
            if line.strip() and not line.startswith('|---') and not line.startswith('| A'):
                # Clean the line
                line = line.strip('|').strip()
                if not line:
                    continue
                    
                # Split by multiple spaces
                parts = line.split()
                if len(parts) < 12:  # Not enough data
                    continue
                
                try:
                    # Extract product code and label
                    product_code = parts[0]
                    
                    # Find where the label ends (looking for the first large number)
                    label_parts = []
                    value_start = 1
                    for j in range(1, len(parts)):
                        if parts[j].replace(',', '').replace('.', '').isdigit():
                            value_start = j
                            break
                        label_parts.append(parts[j])
                    
                    product_label = ' '.join(label_parts)
                    
                    # Extract values (assuming 9 values after the label)
                    values = []
                    for k in range(value_start, min(value_start + 9, len(parts))):
                        val = parts[k].replace(',', '')
                        try:
                            values.append(float(val))
                        except:
                            values.append(np.nan)
                    
                    # We need at least 3 values for 2022, 2023, 2024
                    if len(values) >= 3:
                        data.append({
                            'product_code': product_code,
                            'product_label': product_label,
                            '2022': values[0] * 1000,  # Convert to USD
                            '2023': values[1] * 1000,
                            '2024': values[2] * 1000
                        })
                        
                except Exception as e:
                    print(f"Error parsing line: {line}")
                    print(f"Error: {e}")
                    continue
        
        return pd.DataFrame(data)
    
    @staticmethod
    def parse_exporter_list(content):
        """Parse exporter list data"""
        lines = content.strip().split('\n')
        data = []
        
        # Find where data starts
        start_line = 0
        for i, line in enumerate(lines):
            if 'ExportersExported value' in line:
                start_line = i + 1
                break
        
        for line in lines[start_line:]:
            if line.strip() and not line.startswith('|---') and not line.startswith('| A'):
                line = line.strip('|').strip()
                if not line:
                    continue
                
                # Split the line (exporter name followed by values)
                parts = line.split()
                if len(parts) >= 6:
                    # The exporter name might have spaces
                    # Find where values start (looking for numbers)
                    value_start = 0
                    for j, part in enumerate(parts):
                        if part.replace(',', '').replace('.', '').isdigit():
                            value_start = j
                            break
                    
                    exporter_name = ' '.join(parts[:value_start])
                    
                    # Extract values
                    values = []
                    for k in range(value_start, min(value_start + 5, len(parts))):
                        val = parts[k].replace(',', '')
                        try:
                            values.append(float(val) * 1000)  # Convert to USD
                        except:
                            values.append(np.nan)
                    
                    if len(values) >= 3:  # Need 2022, 2023, 2024
                        data.append({
                            'exporter': exporter_name,
                            '2022': values[2],  # 2022 is the third value
                            '2023': values[3],  # 2023 is the fourth value
                            '2024': values[4] if len(values) > 4 else np.nan
                        })
        
        return pd.DataFrame(data)

class GravityModelForecaster:
    """
    Gravity Model for International Trade Forecasting with Tariff Scenarios
    
    Model: X_ij = A * (Y_i^α * Y_j^β) / D_ij^γ * exp(-τ * T_ij)
    Simplified for tariff impact: X_new = X_base * exp(-τ * ΔT)
    """
    
    def __init__(self, base_year=2024, forecast_year=2030,
                 current_tariff=0.10, elasticity=-3.0,
                 gdp_growth_rate=0.03, inflation_rate=0.02):
        """
        Initialize the gravity model
        
        Parameters:
        -----------
        base_year: int
            Base year for projections
        forecast_year: int
            Target forecast year
        current_tariff: float
            Current average tariff rate (e.g., 0.10 for 10%)
        elasticity: float
            Trade elasticity to tariff changes (empirically -2 to -5)
        gdp_growth_rate: float
            Expected annual GDP growth rate for forecasting
        inflation_rate: float
            Expected annual inflation rate
        """
        self.base_year = base_year
        self.forecast_year = forecast_year
        self.current_tariff = current_tariff
        self.elasticity = elasticity
        self.gdp_growth_rate = gdp_growth_rate
        self.inflation_rate = inflation_rate
        self.years_ahead = forecast_year - base_year
        
        print(f"Initialized Gravity Model with parameters:")
        print(f"  Base Year: {base_year}")
        print(f"  Forecast Year: {forecast_year}")
        print(f"  Current Tariff: {current_tariff*100:.1f}%")
        print(f"  Elasticity (τ): {elasticity}")
        print(f"  GDP Growth Rate: {gdp_growth_rate*100:.1f}% p.a.")
        print(f"  Inflation Rate: {inflation_rate*100:.1f}% p.a.")
        print(f"  Forecast Horizon: {self.years_ahead} years")
    
    def calculate_historical_growth(self, df):
        """
        Calculate historical growth rates and trends
        
        Parameters:
        -----------
        df: DataFrame
            Trade data with columns for multiple years
            
        Returns:
        --------
        DataFrame with growth metrics
        """
        df = df.copy()
        
        # Calculate growth rates
        if '2022' in df.columns and '2023' in df.columns and '2024' in df.columns:
            # Calculate CAGR from 2022-2024
            df['cagr_2yr'] = ((df['2024'] / df['2022']) ** (1/2)) - 1
            
            # Calculate annual growth rates
            df['growth_22_23'] = (df['2023'] / df['2022']) - 1
            df['growth_23_24'] = (df['2024'] / df['2023']) - 1
            
            # Calculate average annual growth
            df['avg_growth_rate'] = (df['growth_22_23'] + df['growth_23_24']) / 2
            
            # Fill missing values
            df['avg_growth_rate'] = df['avg_growth_rate'].fillna(df['cagr_2yr'])
            df['avg_growth_rate'] = df['avg_growth_rate'].fillna(0)
            
        elif '2020' in df.columns and '2021' in df.columns:
            # For datasets with longer history
            years = [col for col in df.columns if col.isdigit()]
            if len(years) >= 3:
                df['cagr'] = ((df[years[-1]] / df[years[0]]) ** (1/(len(years)-1))) - 1
                df['avg_growth_rate'] = df['cagr']
        
        # Cap unrealistic growth rates
        df['avg_growth_rate'] = df['avg_growth_rate'].clip(-0.3, 0.5)
        
        return df
    
    def forecast_base_trade(self, df, growth_column='avg_growth_rate'):
        """
        Forecast trade to 2030 without tariff changes
        
        Parameters:
        -----------
        df: DataFrame
            Trade data with growth rates
        growth_column: str
            Column containing growth rates
            
        Returns:
        --------
        DataFrame with base forecast
        """
        df = df.copy()
        
        # Use the most recent year as base
        if '2024' in df.columns:
            base_value_col = '2024'
        elif '2023' in df.columns:
            base_value_col = '2023'
        else:
            # Find the most recent year column
            year_cols = [col for col in df.columns if col.isdigit()]
            base_value_col = max(year_cols) if year_cols else None
        
        if base_value_col:
            # Base forecast with economic growth
            # Formula: Base_2030 = Base_2024 * (1 + avg_growth + gdp_growth)^years
            df['base_2030'] = df[base_value_col] * (
                (1 + df[growth_column] + self.gdp_growth_rate) ** self.years_ahead
            )
        else:
            raise ValueError("No valid year columns found for base forecast")
        
        # Adjust for inflation
        df['base_2030'] = df['base_2030'] * ((1 + self.inflation_rate) ** self.years_ahead)
        
        # Ensure non-negative values
        df['base_2030'] = df['base_2030'].clip(lower=0)
        
        return df
    
    def calculate_tariff_impact(self, df, base_column='base_2030'):
        """
        Calculate tariff reduction impacts using gravity model
        
        Parameters:
        -----------
        df: DataFrame
            DataFrame with base forecast
        base_column: str
            Column containing base forecast values
            
        Returns:
        --------
        DataFrame with tariff scenario forecasts
        """
        df = df.copy()
        
        # Scenario 1: 5% tariff reduction (from 10% to 5%)
        tariff_change_5pct = 0.05 - self.current_tariff  # -0.05
        impact_factor_5pct = np.exp(self.elasticity * tariff_change_5pct)
        
        df['scenario_5pct_tariff'] = 0.05  # New tariff rate
        df['forecast_5pct_2030'] = df[base_column] * impact_factor_5pct
        
        # Scenario 2: 10% tariff reduction (from 10% to 0%)
        tariff_change_10pct = 0.00 - self.current_tariff  # -0.10
        impact_factor_10pct = np.exp(self.elasticity * tariff_change_10pct)
        
        df['scenario_10pct_tariff'] = 0.00  # New tariff rate
        df['forecast_10pct_2030'] = df[base_column] * impact_factor_10pct
        
        # Calculate percentage changes
        df['growth_5pct_pct'] = ((df['forecast_5pct_2030'] / df[base_column]) - 1) * 100
        df['growth_10pct_pct'] = ((df['forecast_10pct_2030'] / df[base_column]) - 1) * 100
        
        # Calculate absolute changes (in billions USD)
        df['abs_change_5pct'] = (df['forecast_5pct_2030'] - df[base_column]) / 1e9
        df['abs_change_10pct'] = (df['forecast_10pct_2030'] - df[base_column]) / 1e9
        
        # Calculate total trade values
        df['total_without_tariff'] = df[base_column] / 1e9
        df['total_with_5pct_tariff'] = df['forecast_5pct_2030'] / 1e9
        df['total_with_10pct_tariff'] = df['forecast_10pct_2030'] / 1e9
        
        return df
    
    def run_complete_analysis(self, trade_data, data_type='d8_d8'):
        """
        Run complete analysis pipeline
        
        Parameters:
        -----------
        trade_data: DataFrame
            Trade data to analyze
        data_type: str
            Type of data ('d8_d8', 'exporter_list', etc.)
            
        Returns:
        --------
        DataFrame with complete analysis results
        """
        print(f"\nRunning analysis for {data_type} data...")
        
        # Calculate historical growth
        df_with_growth = self.calculate_historical_growth(trade_data)
        
        # Forecast base trade (without tariff changes)
        df_forecast = self.forecast_base_trade(df_with_growth)
        
        # Apply tariff scenarios
        df_final = self.calculate_tariff_impact(df_forecast)
        
        # Sort by base forecast value
        df_final = df_final.sort_values('base_2030', ascending=False)
        
        return df_final
    
    def create_summary_statistics(self, df):
        """
        Create comprehensive summary statistics
        
        Parameters:
        -----------
        df: DataFrame
            Analysis results
            
        Returns:
        --------
        Dictionary with summary statistics
        """
        summary = {
            'total_base_2030_billion': df['base_2030'].sum() / 1e9,
            'total_5pct_2030_billion': df['forecast_5pct_2030'].sum() / 1e9,
            'total_10pct_2030_billion': df['forecast_10pct_2030'].sum() / 1e9,
            'avg_growth_5pct': df['growth_5pct_pct'].mean(),
            'avg_growth_10pct': df['growth_10pct_pct'].mean(),
            'total_abs_change_5pct_billion': df['abs_change_5pct'].sum(),
            'total_abs_change_10pct_billion': df['abs_change_10pct'].sum(),
            'median_growth_5pct': df['growth_5pct_pct'].median(),
            'median_growth_10pct': df['growth_10pct_pct'].median(),
            'std_growth_5pct': df['growth_5pct_pct'].std(),
            'std_growth_10pct': df['growth_10pct_pct'].std(),
            'num_products': len(df),
            'top_5_products_5pct': df.nlargest(5, 'abs_change_5pct')[['product_label', 'abs_change_5pct']].to_dict('records'),
            'top_5_products_10pct': df.nlargest(5, 'abs_change_10pct')[['product_label', 'abs_change_10pct']].to_dict('records'),
            'model_parameters': {
                'base_year': self.base_year,
                'forecast_year': self.forecast_year,
                'current_tariff': f"{self.current_tariff*100:.1f}%",
                'elasticity': self.elasticity,
                'gdp_growth_rate': f"{self.gdp_growth_rate*100:.1f}%",
                'inflation_rate': f"{self.inflation_rate*100:.1f}%"
            }
        }
        
        return summary
    
    def plot_forecast_results(self, df, title_suffix="", top_n=15):
        """
        Create comprehensive visualization of forecast results
        
        Parameters:
        -----------
        df: DataFrame
            Analysis results
        title_suffix: str
            Additional text for plot title
        top_n: int
            Number of top products to display
        """
        # Create figure with subplots
        fig = plt.figure(figsize=(20, 16))
        
        # Colors for different scenarios
        colors = ['#2E86AB', '#A23B72', '#F18F01']
        
        # 1. Top products comparison
        ax1 = plt.subplot(3, 3, 1)
        top_products = df.nlargest(top_n, 'base_2030')
        
        if 'product_label' in top_products.columns:
            product_names = top_products['product_label'].apply(
                lambda x: x[:20] + '...' if len(x) > 20 else x
            )
        else:
            product_names = top_products.index.astype(str)
        
        x = np.arange(len(product_names))
        width = 0.25
        
        ax1.bar(x - width, top_products['total_without_tariff'], width, 
                label='Base (No Tariff Change)', color=colors[0], alpha=0.8)
        ax1.bar(x, top_products['total_with_5pct_tariff'], width, 
                label='5% Tariff', color=colors[1], alpha=0.8)
        ax1.bar(x + width, top_products['total_with_10pct_tariff'], width, 
                label='0% Tariff', color=colors[2], alpha=0.8)
        
        ax1.set_xlabel('Products', fontsize=10)
        ax1.set_ylabel('Trade Value (Billion USD)', fontsize=10)
        ax1.set_title(f'Top {top_n} Products: 2030 Forecast Comparison', fontsize=12, fontweight='bold')
        ax1.set_xticks(x)
        ax1.set_xticklabels(product_names, rotation=45, ha='right', fontsize=8)
        ax1.legend(fontsize=9)
        ax1.grid(True, alpha=0.3)
        
        # 2. Growth impact by scenario
        ax2 = plt.subplot(3, 3, 2)
        growth_data = top_products[['growth_5pct_pct', 'growth_10pct_pct']]
        
        x = np.arange(len(product_names))
        ax2.bar(x - width/2, growth_data['growth_5pct_pct'], width, 
                label='5% Tariff Reduction', color=colors[1], alpha=0.8)
        ax2.bar(x + width/2, growth_data['growth_10pct_pct'], width, 
                label='10% Tariff Reduction', color=colors[2], alpha=0.8)
        
        ax2.axhline(y=0, color='black', linestyle='-', linewidth=0.5, alpha=0.5)
        ax2.set_xlabel('Products', fontsize=10)
        ax2.set_ylabel('Growth Impact (%)', fontsize=10)
        ax2.set_title('Percentage Growth from Base Forecast', fontsize=12, fontweight='bold')
        ax2.set_xticks(x)
        ax2.set_xticklabels(product_names, rotation=45, ha='right', fontsize=8)
        ax2.legend(fontsize=9)
        ax2.grid(True, alpha=0.3)
        
        # 3. Total trade comparison
        ax3 = plt.subplot(3, 3, 3)
        total_trade = {
            'Base Forecast': df['base_2030'].sum() / 1e12,
            'With 5% Tariff': df['forecast_5pct_2030'].sum() / 1e12,
            'With 0% Tariff': df['forecast_10pct_2030'].sum() / 1e12
        }
        
        bars = ax3.bar(total_trade.keys(), total_trade.values(), color=colors)
        ax3.set_ylabel('Total Trade (Trillion USD)', fontsize=10)
        ax3.set_title('Aggregate Trade Impact', fontsize=12, fontweight='bold')
        ax3.grid(True, alpha=0.3)
        
        # Add value labels on bars
        for bar, value in zip(bars, total_trade.values()):
            height = bar.get_height()
            ax3.text(bar.get_x() + bar.get_width()/2., height + 0.001,
                    f'{value:.3f}T', ha='center', va='bottom', fontweight='bold')
        
        # 4. Absolute change comparison
        ax4 = plt.subplot(3, 3, 4)
        top_changes = df.nlargest(10, 'abs_change_10pct')
        
        if 'product_label' in top_changes.columns:
            change_product_names = top_changes['product_label'].apply(
                lambda x: x[:15] + '...' if len(x) > 15 else x
            )
        else:
            change_product_names = top_changes.index.astype(str)
        
        x = np.arange(len(change_product_names))
        ax4.bar(x - width/2, top_changes['abs_change_5pct'], width, 
                label='5% Tariff Reduction', color=colors[1], alpha=0.8)
        ax4.bar(x + width/2, top_changes['abs_change_10pct'], width, 
                label='10% Tariff Reduction', color=colors[2], alpha=0.8)
        
        ax4.set_xlabel('Products', fontsize=10)
        ax4.set_ylabel('Absolute Change (Billion USD)', fontsize=10)
        ax4.set_title('Top Products: Absolute Increase from Base', fontsize=12, fontweight='bold')
        ax4.set_xticks(x)
        ax4.set_xticklabels(change_product_names, rotation=45, ha='right', fontsize=8)
        ax4.legend(fontsize=9)
        ax4.grid(True, alpha=0.3)
        
        # 5. Growth rate distribution
        ax5 = plt.subplot(3, 3, 5)
        growth_rates = df[['growth_5pct_pct', 'growth_10pct_pct']]
        
        boxplot = ax5.boxplot([growth_rates['growth_5pct_pct'].dropna(), 
                               growth_rates['growth_10pct_pct'].dropna()],
                             labels=['5% Tariff', '0% Tariff'],
                             patch_artist=True)
        
        for patch, color in zip(boxplot['boxes'], colors[1:]):
            patch.set_facecolor(color)
            patch.set_alpha(0.7)
        
        ax5.set_ylabel('Growth Rate (%)', fontsize=10)
        ax5.set_title('Distribution of Growth Rates', fontsize=12, fontweight='bold')
        ax5.grid(True, alpha=0.3)
        
        # 6. Historical vs Forecast trend
        ax6 = plt.subplot(3, 3, 6)
        if '2022' in df.columns and '2023' in df.columns and '2024' in df.columns:
            historical_years = ['2022', '2023', '2024']
            forecast_years = ['Base 2030', '5% Tariff', '0% Tariff']
            
            # Calculate aggregate values
            historical_agg = [df[year].sum() / 1e9 for year in historical_years]
            forecast_agg = [
                df['base_2030'].sum() / 1e9,
                df['forecast_5pct_2030'].sum() / 1e9,
                df['forecast_10pct_2030'].sum() / 1e9
            ]
            
            all_years = historical_years + forecast_years
            all_values = historical_agg + forecast_agg
            
            # Plot line with markers
            line = ax6.plot(all_years, all_values, marker='o', linewidth=2, markersize=8, 
                           color=colors[0], label='Total Trade')
            
            # Add forecast point markers with different colors - FIXED HERE
            # Plot each forecast point separately
            for i, (year, value, color) in enumerate(zip(forecast_years, forecast_agg, colors)):
                ax6.plot(year, value, 'o', markersize=10, color=color)
            
            ax6.set_xlabel('Year', fontsize=10)
            ax6.set_ylabel('Total Trade (Billion USD)', fontsize=10)
            ax6.set_title('Historical Trend and Forecast', fontsize=12, fontweight='bold')
            ax6.grid(True, alpha=0.3)
            ax6.tick_params(axis='x', rotation=45)
        
        # 7. Percentage change heatmap (simplified)
        ax7 = plt.subplot(3, 3, 7)
        top_10 = df.nlargest(10, 'base_2030')
        heatmap_data = top_10[['growth_5pct_pct', 'growth_10pct_pct']].T
        
        im = ax7.imshow(heatmap_data, aspect='auto', cmap='RdYlGn')
        
        if 'product_label' in top_10.columns:
            product_labels = top_10['product_label'].apply(
                lambda x: x[:10] + '...' if len(x) > 10 else x
            )
        else:
            product_labels = [f'Product {i+1}' for i in range(len(top_10))]
        
        ax7.set_xticks(np.arange(len(product_labels)))
        ax7.set_xticklabels(product_labels, rotation=45, ha='right', fontsize=8)
        ax7.set_yticks([0, 1])
        ax7.set_yticklabels(['5% Tariff', '0% Tariff'], fontsize=9)
        ax7.set_title('Growth Impact Heatmap (Top 10)', fontsize=12, fontweight='bold')
        
        # Add text annotations
        for i in range(heatmap_data.shape[0]):
            for j in range(heatmap_data.shape[1]):
                text = ax7.text(j, i, f'{heatmap_data.iloc[i, j]:.1f}%',
                              ha="center", va="center", color="black", fontsize=8)
        
        # 8. Elasticity sensitivity analysis
        ax8 = plt.subplot(3, 3, 8)
        elasticities = np.arange(-5, -1, 0.5)
        total_base = df['base_2030'].sum() / 1e12
        
        scenario_5pct_totals = []
        scenario_10pct_totals = []
        
        for elastic in elasticities:
            impact_5pct = np.exp(elastic * (0.05 - self.current_tariff))
            impact_10pct = np.exp(elastic * (0.00 - self.current_tariff))
            
            scenario_5pct_totals.append(total_base * impact_5pct)
            scenario_10pct_totals.append(total_base * impact_10pct)
        
        ax8.plot(elasticities, scenario_5pct_totals, marker='o', 
                label='5% Tariff', color=colors[1], linewidth=2)
        ax8.plot(elasticities, scenario_10pct_totals, marker='s', 
                label='0% Tariff', color=colors[2], linewidth=2)
        
        ax8.set_xlabel('Elasticity (τ)', fontsize=10)
        ax8.set_ylabel('Total Trade (Trillion USD)', fontsize=10)
        ax8.set_title('Sensitivity to Elasticity Parameter', fontsize=12, fontweight='bold')
        ax8.legend(fontsize=9)
        ax8.grid(True, alpha=0.3)
        
        # 9. Pie chart of product composition
        ax9 = plt.subplot(3, 3, 9)
        top_8 = df.nlargest(8, 'base_2030')
        other_total = df['base_2030'].sum() - top_8['base_2030'].sum()
        
        pie_values = list(top_8['base_2030'] / 1e9) + [other_total / 1e9]
        
        if 'product_label' in top_8.columns:
            pie_labels = list(top_8['product_label'].apply(
                lambda x: x[:10] + '...' if len(x) > 10 else x
            )) + ['Other Products']
        else:
            pie_labels = [f'Product {i+1}' for i in range(8)] + ['Other Products']
        
        pie_colors = plt.cm.tab20c(np.arange(len(pie_values)))
        wedges, texts, autotexts = ax9.pie(pie_values, labels=pie_labels, autopct='%1.1f%%',
                                          startangle=90, colors=pie_colors, textprops={'fontsize': 8})
        
        ax9.set_title('Product Composition (Base 2030)', fontsize=12, fontweight='bold')
        
        plt.suptitle(f'Gravity Model Trade Forecasts for {self.forecast_year}\n'
                    f'D-8 Internal Trade Analysis {title_suffix}', 
                    fontsize=16, fontweight='bold', y=1.02)
        
        plt.tight_layout()
        plt.show()
        
        return fig
    
    def export_results(self, df, filename_prefix="gravity_model_results"):
        """
        Export analysis results to Excel with multiple sheets
        
        Parameters:
        -----------
        df: DataFrame
            Analysis results
        filename_prefix: str
            Prefix for the output filename
        """
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"{filename_prefix}_{timestamp}.xlsx"
        
        # Create summary sheet
        summary_stats = self.create_summary_statistics(df)
        summary_df = pd.DataFrame([summary_stats])
        
        # Create detailed results sheet
        detailed_cols = ['product_code', 'product_label', '2022', '2023', '2024',
                        'avg_growth_rate', 'base_2030', 'forecast_5pct_2030',
                        'forecast_10pct_2030', 'growth_5pct_pct', 'growth_10pct_pct',
                        'abs_change_5pct', 'abs_change_10pct']
        
        detailed_df = df[detailed_cols].copy()
        
        # Format values
        for col in ['2022', '2023', '2024', 'base_2030', 'forecast_5pct_2030', 'forecast_10pct_2030']:
            if col in detailed_df.columns:
                detailed_df[col] = detailed_df[col].apply(lambda x: f"{x:,.0f}")
        
        for col in ['avg_growth_rate', 'growth_5pct_pct', 'growth_10pct_pct']:
            if col in detailed_df.columns:
                detailed_df[col] = detailed_df[col].apply(lambda x: f"{x:.2f}%")
        
        for col in ['abs_change_5pct', 'abs_change_10pct']:
            if col in detailed_df.columns:
                detailed_df[col] = detailed_df[col].apply(lambda x: f"{x:.3f} B")
        
        # Create Excel writer
        with pd.ExcelWriter(filename, engine='openpyxl') as writer:
            summary_df.to_excel(writer, sheet_name='Summary', index=False)
            detailed_df.to_excel(writer, sheet_name='Detailed Results', index=False)
            
            # Add parameters sheet
            params_df = pd.DataFrame([self.__dict__])
            params_df.to_excel(writer, sheet_name='Model Parameters', index=False)
        
        print(f"\nResults exported to: {filename}")
        return filename

def create_sample_data():
    """
    Create sample trade data for demonstration
    """
    sample_data = [
        {'product_code': 'TOTAL', 'product_label': 'All Products', '2022': 1207970799000, '2023': 1222486391000, '2024': 1062226321000},
        {'product_code': '27', 'product_label': 'Mineral Fuels, Mineral Oils', '2022': 282754506000, '2023': 262228020000, '2024': 174792260000},
        {'product_code': '15', 'product_label': 'Animal/Vegetable Fats and Oils', '2022': 1250473485000, '2023': 908011721000, '2024': 634950880000},
        {'product_code': '72', 'product_label': 'Iron and Steel', '2022': 379403242000, '2023': 544162653000, '2024': 464646761000},
        {'product_code': '84', 'product_label': 'Nuclear Reactors, Machinery', '2022': 318600830000, '2023': 300651612000, '2024': 251612492000},
        {'product_code': '39', 'product_label': 'Plastics and Articles', '2022': 324823329000, '2023': 288046956000, '2024': 246880469000},
        {'product_code': '85', 'product_label': 'Electrical Machinery', '2022': 260793026000, '2023': 238293515000, '2024': 215848485000},
        {'product_code': '52', 'product_label': 'Cotton', '2022': 185723214000, '2023': 166262920000, '2024': 148739549000},
        {'product_code': '74', 'product_label': 'Copper and Articles', '2022': 164481011000, '2023': 158396713000, '2024': 136467611000},
        {'product_code': '38', 'product_label': 'Miscellaneous Chemical Products', '2022': 195558013000, '2023': 147745219000, '2024': 138431753000},
        {'product_code': '29', 'product_label': 'Organic Chemicals', '2022': 157076712000, '2023': 136572934000, '2024': 891097288000},
        {'product_code': '18', 'product_label': 'Cocoa and Cocoa Preparations', '2022': 64935360000, '2023': 69821135000, '2024': 32470140000},
        {'product_code': '87', 'product_label': 'Vehicles', '2022': 159031612000, '2023': 128993448000, '2024': 93410720000},
        {'product_code': '76', 'product_label': 'Aluminium and Articles', '2022': 212974813000, '2023': 124644617000, '2024': 75062810000},
        {'product_code': '10', 'product_label': 'Cereals', '2022': 31246780000, '2023': 52775830000, '2024': 21942310000}
    ]
    
    return pd.DataFrame(sample_data)

def main():
    """
    Main execution function
    """
    print("=" * 80)
    print("GRAVITY MODEL OF INTERNATIONAL TRADE - FORECASTING TOOL")
    print("=" * 80)
    print("\nForecasting exports for 2030 with tariff reduction scenarios")
    print("Using simplified gravity model: X_new = X_base * exp(-τ * ΔT)")
    print("\n" + "=" * 80)
    
    # Initialize the gravity model forecaster
    forecaster = GravityModelForecaster(
        base_year=2024,
        forecast_year=2030,
        current_tariff=0.10,      # 10% current tariff
        elasticity=-3.0,          # Trade elasticity
        gdp_growth_rate=0.03,     # 3% annual GDP growth
        inflation_rate=0.02       # 2% annual inflation
    )
    
    # Load or create sample data
    print("\n1. LOADING DATA")
    print("-" * 40)
    
    # For demonstration, we'll use sample data
    sample_df = create_sample_data()
    
    print(f"Loaded {len(sample_df)} product categories")
    print(f"Total trade in 2024: ${sample_df['2024'].sum()/1e9:,.2f} billion")
    
    # Run the analysis
    print("\n2. RUNNING GRAVITY MODEL ANALYSIS")
    print("-" * 40)
    
    results_df = forecaster.run_complete_analysis(sample_df, data_type='d8_d8')
    
    # Display results
    print("\n3. ANALYSIS RESULTS")
    print("-" * 40)
    
    # Show key statistics
    summary = forecaster.create_summary_statistics(results_df)
    
    print(f"\nTotal Trade Forecast for 2030 (Billions USD):")
    print(f"  Base (No Tariff Change): ${summary['total_base_2030_billion']:,.2f}B")
    print(f"  With 5% Tariff:          ${summary['total_5pct_2030_billion']:,.2f}B "
          f"(+${summary['total_abs_change_5pct_billion']:,.2f}B)")
    print(f"  With 0% Tariff:          ${summary['total_10pct_2030_billion']:,.2f}B "
          f"(+${summary['total_abs_change_10pct_billion']:,.2f}B)")
    
    print(f"\nGrowth Impact:")
    print(f"  Average with 5% tariff reduction:  {summary['avg_growth_5pct']:.2f}%")
    print(f"  Average with 10% tariff reduction: {summary['avg_growth_10pct']:.2f}%")
    
    print(f"\nTop Products Benefiting from Tariff Reductions:")
    print("\n5% Tariff Reduction:")
    for i, product in enumerate(summary['top_5_products_5pct'], 1):
        print(f"  {i}. {product['product_label']}: +${product['abs_change_5pct']:.3f}B")
    
    print("\n10% Tariff Reduction:")
    for i, product in enumerate(summary['top_5_products_10pct'], 1):
        print(f"  {i}. {product['product_label']}: +${product['abs_change_10pct']:.3f}B")
    
    # Display detailed table for top products
    print("\n" + "=" * 80)
    print("DETAILED FORECAST FOR TOP PRODUCTS (Billions USD)")
    print("=" * 80)
    
    top_products_display = results_df.head(10).copy()
    display_cols = ['product_label', '2024', 'base_2030', 
                   'forecast_5pct_2030', 'forecast_10pct_2030',
                   'growth_5pct_pct', 'growth_10pct_pct']
    
    display_df = top_products_display[display_cols].copy()
    
    # Convert to billions for display
    for col in ['2024', 'base_2030', 'forecast_5pct_2030', 'forecast_10pct_2030']:
        display_df[col] = display_df[col] / 1e9
    
    # Format percentages
    for col in ['growth_5pct_pct', 'growth_10pct_pct']:
        display_df[col] = display_df[col].apply(lambda x: f"{x:.2f}%")
    
    # Format billions
    for col in ['2024', 'base_2030', 'forecast_5pct_2030', 'forecast_10pct_2030']:
        display_df[col] = display_df[col].apply(lambda x: f"{x:,.2f}")
    
    # Rename columns for display
    display_df.columns = ['Product', '2024 Actual', 'Base 2030', '5% Tariff 2030', 
                         '0% Tariff 2030', 'Growth (5%)', 'Growth (0%)']
    
    print(display_df.to_string(index=False))
    
    # Create visualizations
    print("\n4. GENERATING VISUALIZATIONS")
    print("-" * 40)
    
    fig = forecaster.plot_forecast_results(results_df, title_suffix="", top_n=10)
    
    # Additional sensitivity analysis
    print("\n5. SENSITIVITY ANALYSIS")
    print("-" * 40)
    
    print("\nImpact of Different Elasticity Assumptions on Total Trade:")
    print("\n" + "-" * 70)
    print(f"{'Elasticity (τ)':<15} {'Base 2030':<15} {'5% Tariff':<15} {'0% Tariff':<15} {'5% Growth':<15}")
    print("-" * 70)
    
    elasticities = [-2.0, -2.5, -3.0, -3.5, -4.0, -4.5, -5.0]
    base_total = results_df['base_2030'].sum() / 1e12
    
    for elasticity in elasticities:
        forecaster.elasticity = elasticity
        temp_results = forecaster.calculate_tariff_impact(results_df)
        
        total_5pct = temp_results['forecast_5pct_2030'].sum() / 1e12
        total_10pct = temp_results['forecast_10pct_2030'].sum() / 1e12
        growth_5pct = ((total_5pct / base_total) - 1) * 100
        
        print(f"{elasticity:<15.1f} {base_total:<15.3f} {total_5pct:<15.3f} "
              f"{total_10pct:<15.3f} {growth_5pct:<15.2f}%")
    
    # Reset elasticity to original
    forecaster.elasticity = -3.0
    
    # Export results
    print("\n6. EXPORTING RESULTS")
    print("-" * 40)
    
    export_file = forecaster.export_results(results_df, "d8_trade_forecast")
    
    print("\n" + "=" * 80)
    print("ANALYSIS COMPLETE")
    print("=" * 80)
    
    print("\nKey Takeaways:")
    print("1. Tariff reductions significantly boost trade volumes")
    print("2. The impact varies by product category")
    print("3. Complete tariff elimination has the largest effect")
    print("4. Sensitivity to elasticity parameter is important for policy decisions")
    
    return results_df, summary

if __name__ == "__main__":
    # Run the complete analysis
    results, summary = main()
    
    # Example: Analyze actual data from your files
    def analyze_actual_data():
        """Example of how to analyze actual data from your files"""
        print("\n" + "=" * 80)
        print("ANALYZING ACTUAL DATA FROM YOUR FILES")
        print("=" * 80)
        
        # Initialize parser and forecaster
        parser = TradeDataParser()
        forecaster = GravityModelForecaster(
            base_year=2024,
            forecast_year=2030,
            current_tariff=0.10,
            elasticity=-3.0
        )
        
        # Example: Parse D-8 trade data (you would use your actual file content)
        try:
            # Read your actual file
            with open('Trade_Map_-_Bilateral_trade_between_Developing_-_8_(D-8)_and_Developing_-_8_(D-8).xls', 'r', encoding='utf-8') as f:
                d8_content = f.read()
            
            # Parse the data
            d8_df = parser.parse_d8_d8_trade(d8_content)
            print(f"Successfully parsed {len(d8_df)} products from D-8 trade data")
            
            # Run analysis
            d8_results = forecaster.run_complete_analysis(d8_df, data_type='d8_d8')
            
            # Display summary
            d8_summary = forecaster.create_summary_statistics(d8_results)
            print(f"\nD-8 Trade Forecast Summary:")
            print(f"Base 2030: ${d8_summary['total_base_2030_billion']:,.2f}B")
            print(f"With 5% tariff: ${d8_summary['total_5pct_2030_billion']:,.2f}B")
            print(f"With 0% tariff: ${d8_summary['total_10pct_2030_billion']:,.2f}B")
            
            # Export results
            forecaster.export_results(d8_results, "d8_actual_analysis")
            
        except FileNotFoundError:
            print("File not found. Please ensure the file is in the current directory.")
        except Exception as e:
            print(f"Error analyzing actual data: {e}")
    
    # Uncomment to run actual data analysis
    # analyze_actual_data()