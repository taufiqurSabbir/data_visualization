/* DataViz Pro — app.js — Dynamic Data Loading */

// ── State ──
let autoData = [], tradeData = [], exportersData = [], oicSupplyData = [], d8OicData = [], gccOicData = [];
let charts = {}, editIndex = -1, sortCol = '', sortAsc = true;
let selectedRows = new Set(), currentPage = 1, activityLog = [];

// ── Colors ──
const C = {
  blue: 'rgba(88,166,255,', purple: 'rgba(163,113,247,', pink: 'rgba(247,120,186,',
  cyan: 'rgba(61,219,217,', green: 'rgba(63,185,80,', orange: 'rgba(210,153,34,', red: 'rgba(248,81,73,'
};
const s = c => c + '1)'; const a = (c, v) => c + v + ')';
const PAL = [s(C.blue), s(C.purple), s(C.pink), s(C.cyan), s(C.green), s(C.orange), s(C.red)];
const PALA = [a(C.blue, .35), a(C.purple, .35), a(C.pink, .35), a(C.cyan, .35), a(C.green, .35), a(C.orange, .35), a(C.red, .35)];
const fmt$ = n => '$' + n.toLocaleString();
const fmtB = n => '$' + (n / 1e9).toFixed(2) + 'B';
const fmtT = n => '$' + (n / 1e12).toFixed(3) + 'T';
const fmtK = n => '$' + (n / 1e3).toFixed(1) + 'K';

// ── Gravity Model ──
const GM = { currentTariff: .10, elasticity: -3.0, gdpGrowth: .03, inflation: .02, yearsAhead: 6 };

// ═══════ CSV PARSER ═══════
function parseCSV(csv) {
  const lines = csv.trim().split('\n'); if (lines.length < 2) return [];
  const h = lines[0].split(',').map(x => x.trim().replace(/^"|"$/g, ''));
  return lines.slice(1).filter(l => l.trim()).map(line => {
    const vals = []; let cur = '', inQ = false;
    for (let ch of line) { if (ch === '"') { inQ = !inQ; } else if (ch === ',' && !inQ) { vals.push(cur.trim()); cur = ''; } else cur += ch; }
    vals.push(cur.trim());
    const obj = {}; h.forEach((k, i) => {
      let v = vals[i] || ''; v = v.replace(/^"|"$/g, '');
      const n = parseFloat(v); obj[k] = (!isNaN(n) && v !== '' && !/^\d{4}-/.test(v)) ? n : v;
    }); return obj;
  });
}

function parseAutoCSV(csv) {
  const lines = csv.trim().split('\n'); const h = lines[0].split(',').map(x => x.trim());
  return lines.slice(1).filter(l => l.trim()).map(l => {
    const v = l.split(',').map(x => x.trim()); const o = {};
    h.forEach((k, i) => {
      if (['Recession', 'Automobile_Sales', 'Advertising_Expenditure', 'Year'].includes(k)) o[k] = parseInt(v[i]) || 0;
      else if (k === 'unemployment_rate') o[k] = parseFloat(v[i]) || 0; else o[k] = v[i];
    }); return o;
  });
}

// ═══════ DYNAMIC FILE LOADING ═══════
async function fetchCSV(path) {
  try { const r = await fetch(path); if (!r.ok) throw new Error(r.statusText); return await r.text(); }
  catch (e) { console.warn(`Failed to load ${path}:`, e); return null; }
}

async function loadAllData() {
  const status = msg => { const el = document.getElementById('table-info'); if (el) el.textContent = msg; };

  // 1. Automobile Sales
  status('Loading automobile_sales.csv...');
  let autoCsv = await fetchCSV('automobile_sales.csv');
  if (autoCsv) { autoData = parseAutoCSV(autoCsv); logActivity(`Loaded ${autoData.length} auto records from CSV`, '#3fb950'); }
  else { logActivity('automobile_sales.csv not found, no auto data', '#f85149'); }

  // 2. D8 bilateral trade
  status('Loading D-8 bilateral trade data...');
  let d8Csv = await fetchCSV('data/d8_bilateral_trade.csv');
  if (d8Csv) {
    tradeData = parseCSV(d8Csv).filter(d => d.Product_Code && d.Product_Code !== 'Product_Code');
    logActivity(`Loaded ${tradeData.length} D-8 trade products from CSV`, '#3fb950');
  }
  else logActivity('d8_bilateral_trade.csv not found', '#f85149');

  // 3. Exporters
  status('Loading exporters data...');
  let expCsv = await fetchCSV('data/exporters_all_products.csv');
  if (expCsv) {
    exportersData = parseCSV(expCsv).filter(d => d.Exporters);
    logActivity(`Loaded ${exportersData.length} exporter records`, '#58a6ff');
  }

  // 4. OIC supply
  let oicCsv = await fetchCSV('data/oic_supply_markets.csv');
  if (oicCsv) {
    oicSupplyData = parseCSV(oicCsv).filter(d => d.Exporters);
    logActivity(`Loaded ${oicSupplyData.length} OIC supply markets`, '#58a6ff');
  }

  // 5. D8-OIC trade
  let d8oicCsv = await fetchCSV('data/d8_oic_trade.csv');
  if (d8oicCsv) {
    d8OicData = parseCSV(d8oicCsv).filter(d => d.Product_Code && d.Product_Code !== 'Product_Code');
    logActivity(`Loaded ${d8OicData.length} D8-OIC products`, '#58a6ff');
  }

  // 6. GCC-OIC supply
  let gccCsv = await fetchCSV('data/gcc_oic_supply.csv');
  if (gccCsv) {
    gccOicData = parseCSV(gccCsv).filter(d => d.Exporters);
    logActivity(`Loaded ${gccOicData.length} GCC-OIC supply records`, '#58a6ff');
  }

  status('All data loaded');
}

// ═══════ CHART.JS CONFIG ═══════
Chart.defaults.color = '#8b949e'; Chart.defaults.font.family = "'Inter',sans-serif";
Chart.defaults.plugins.legend.labels.usePointStyle = true; Chart.defaults.plugins.legend.labels.pointStyle = 'circle';
Chart.defaults.plugins.legend.labels.padding = 14; Chart.defaults.animation.duration = 800; Chart.defaults.elements.bar.borderRadius = 4;
const tipStyle = {
  backgroundColor: 'rgba(13,17,23,.95)', titleColor: '#e6edf3', bodyColor: '#8b949e',
  borderColor: 'rgba(255,255,255,0.08)', borderWidth: 1, cornerRadius: 8, padding: 12
};
function cOpts(extra) {
  return {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: true, position: 'top' }, title: { display: false }, tooltip: tipStyle },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.03)' }, ticks: { maxRotation: 45, font: { size: 10 } } },
      y: { grid: { color: 'rgba(255,255,255,0.03)' }, ticks: { font: { size: 10 } } }
    }, ...extra
  };
}
function mkChart(id, type, cfg) {
  if (charts[id]) charts[id].destroy(); const el = document.getElementById(id);
  if (!el) return null; charts[id] = new Chart(el, { type, ...cfg }); return charts[id];
}

// ═══════ TOAST ═══════
function toast(msg, type = 'info') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
  const c = document.getElementById('toast-container'); const t = document.createElement('div');
  t.className = `toast toast-${type}`; t.innerHTML = `<span class="toast-icon">${icons[type]}</span>${msg}`;
  c.appendChild(t); setTimeout(() => { t.classList.add('removing'); setTimeout(() => t.remove(), 300); }, 3000);
}

// ═══════ CONFIRM ═══════
let confirmResolve = null;
function showConfirm(title, msg, icon = '⚠️') {
  return new Promise(res => {
    confirmResolve = res;
    document.getElementById('confirm-title').textContent = title; document.getElementById('confirm-message').textContent = msg;
    document.getElementById('confirm-icon').textContent = icon; document.getElementById('confirm-overlay').classList.add('active');
  });
}

// ═══════ ACTIVITY LOG ═══════
function logActivity(text, color = '#58a6ff') {
  activityLog.unshift({ text, color, time: new Date() });
  if (activityLog.length > 20) activityLog.pop(); renderActivityLog();
}
function renderActivityLog() {
  const el = document.getElementById('activity-log'); if (!el) return;
  el.innerHTML = activityLog.slice(0, 8).map(a => `<li class="activity-item">
    <span class="activity-dot" style="background:${a.color}"></span>
    <div><div>${a.text}</div><div class="activity-time">${a.time.toLocaleTimeString()}</div></div></li>`).join('');
}

// ═══════ FILTERS ═══════
function populateFilters() {
  const types = [...new Set(autoData.map(d => d.Vehicle_Type))];
  const years = [...new Set(autoData.map(d => d.Year))].sort();
  ['auto-filter-type', 'mgmt-filter-type'].forEach(id => {
    const el = document.getElementById(id);
    types.forEach(t => { el.innerHTML += `<option value="${t}">${t}</option>`; });
  });
  const yel = document.getElementById('auto-filter-year');
  years.forEach(y => { yel.innerHTML += `<option value="${y}">${y}</option>`; });
  document.getElementById('badge-auto-count').textContent = autoData.length;
}
function filteredAuto() {
  const t = document.getElementById('auto-filter-type').value;
  const r = document.getElementById('auto-filter-recession').value;
  const y = document.getElementById('auto-filter-year').value;
  return autoData.filter(d => {
    if (t !== 'all' && d.Vehicle_Type !== t) return false;
    if (r !== 'all' && String(d.Recession) !== r) return false; if (y !== 'all' && String(d.Year) !== y) return false; return true;
  });
}

// ═══════ TRADE COMPUTATION (from dynamic data) ═══════
function computeTrade() {
  const src = tradeData.length ? tradeData : [];
  return src.filter(d => String(d.Product_Code) !== 'TOTAL').map(d => {
    const e22 = d.World_Export_2022 || 0, e23 = d.World_Export_2023 || 0, e24 = d.World_Export_2024 || 0;
    if (!e22 || !e23 || !e24) return null;
    let avgG = ((e23 / e22 - 1) + (e24 / e23 - 1)) / 2; avgG = Math.max(-.3, Math.min(.5, avgG));
    const bf = e24 * 1000 * Math.pow(1 + avgG + GM.gdpGrowth, GM.yearsAhead) * Math.pow(1 + GM.inflation, GM.yearsAhead);
    const base2030 = Math.max(0, bf);
    return {
      ...d, y2022: e22 * 1000, y2023: e23 * 1000, y2024: e24 * 1000, avgGrowth: avgG,
      base2030, tariff5: Math.max(0, base2030 * Math.exp(GM.elasticity * (.05 - GM.currentTariff))),
      tariff0: Math.max(0, base2030 * Math.exp(GM.elasticity * (0 - GM.currentTariff)))
    };
  }).filter(Boolean);
}

// ═══════ OVERVIEW ═══════
function renderOverview() {
  const totalSales = autoData.reduce((s, d) => s + d.Automobile_Sales, 0);
  const totalAd = autoData.reduce((s, d) => s + d.Advertising_Expenditure, 0);
  const td = computeTrade(); const totalBase = td.reduce((s, d) => s + d.base2030, 0);
  const recCount = autoData.filter(d => d.Recession === 1).length;
  const types = [...new Set(autoData.map(d => d.Vehicle_Type))];

  document.getElementById('overview-kpis').innerHTML = `
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Auto Records</div><div class="kpi-icon">📦</div></div>
      <div class="kpi-value">${autoData.length}</div><div class="kpi-change positive">Loaded from CSV</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Total Sales</div><div class="kpi-icon">🚗</div></div>
      <div class="kpi-value">${totalSales.toLocaleString()}</div><div class="kpi-change positive">${types.length} types</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Trade Products</div><div class="kpi-icon">🌍</div></div>
      <div class="kpi-value">${td.length}</div><div class="kpi-change positive">From D-8 data files</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Trade 2030 Base</div><div class="kpi-icon">📊</div></div>
      <div class="kpi-value">${fmtT(totalBase)}</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Exporters</div><div class="kpi-icon">🏭</div></div>
      <div class="kpi-value">${exportersData.length}</div><div class="kpi-change positive">Countries loaded</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">OIC Markets</div><div class="kpi-icon">🏪</div></div>
      <div class="kpi-value">${oicSupplyData.length}</div><div class="kpi-change positive">Supply markets</div></div>`;

  // Sales doughnut
  if (autoData.length) {
    const adByType = types.map(t => autoData.filter(d => d.Vehicle_Type === t).reduce((s, d) => s + d.Automobile_Sales, 0));
    mkChart('chart-ov-sales-dist', 'doughnut', {
      data: { labels: types, datasets: [{ data: adByType, backgroundColor: PAL, borderWidth: 0, hoverOffset: 8 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom', labels: { font: { size: 10 } } }, tooltip: tipStyle } }
    });
  }

  // Trade top 5
  if (td.length) {
    const top5 = td.sort((a, b) => b.y2024 - a.y2024).slice(0, 5);
    mkChart('chart-ov-trade-top5', 'bar', {
      data: {
        labels: top5.map(d => d.Product_Label || d.label || ''),
        datasets: [{ label: '2024 Trade (B)', data: top5.map(d => d.y2024 / 1e9), backgroundColor: PALA.slice(0, 5), borderColor: PAL.slice(0, 5), borderWidth: 2 }]
      },
      options: cOpts({ plugins: { legend: { display: false }, tooltip: tipStyle } })
    });
  }

  // Sales trend
  if (autoData.length) {
    const sorted = [...autoData].sort((a, b) => new Date(a.Date) - new Date(b.Date));
    mkChart('chart-ov-trend', 'line', {
      data: {
        labels: sorted.map(d => d.Date), datasets: [
          { label: 'Sales', data: sorted.map(d => d.Automobile_Sales), borderColor: s(C.blue), backgroundColor: a(C.blue, .1), fill: true, tension: .4, pointRadius: 5, pointHoverRadius: 8 },
          { label: 'Ad Spend (÷10)', data: sorted.map(d => d.Advertising_Expenditure / 10), borderColor: s(C.purple), backgroundColor: a(C.purple, .1), fill: true, tension: .4, pointRadius: 4, borderDash: [5, 3] }
        ]
      }, options: cOpts()
    });
  }

  // Trade polar
  if (td.length) {
    const top6 = td.sort((a, b) => b.base2030 - a.base2030).slice(0, 6);
    mkChart('chart-ov-trade-balance', 'polarArea', {
      data: {
        labels: top6.map(d => d.Product_Label || ''),
        datasets: [{ data: top6.map(d => d.base2030 / 1e9), backgroundColor: PALA.slice(0, 6), borderColor: PAL.slice(0, 6), borderWidth: 2 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { font: { size: 10 } } }, tooltip: tipStyle },
        scales: { r: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { display: false } } }
      }
    });
  }
}

// ═══════ AUTOMOBILE ═══════
function renderAutoKPIs() {
  const data = filteredAuto();
  const ts = data.reduce((s, d) => s + d.Automobile_Sales, 0); const avg = data.length ? Math.round(ts / data.length) : 0;
  const ta = data.reduce((s, d) => s + d.Advertising_Expenditure, 0);
  const au = data.length ? (data.reduce((s, d) => s + d.unemployment_rate, 0) / data.length).toFixed(1) : 0;
  const maxS = data.length ? Math.max(...data.map(d => d.Automobile_Sales)) : 0;
  const minS = data.length ? Math.min(...data.map(d => d.Automobile_Sales)) : 0;
  document.getElementById('auto-kpis').innerHTML = `
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Total Sales</div><div class="kpi-icon">📦</div></div>
      <div class="kpi-value">${ts.toLocaleString()}</div><div class="kpi-change positive">${data.length} records</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Avg Sales</div><div class="kpi-icon">📈</div></div>
      <div class="kpi-value">${avg.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Total Ad Spend</div><div class="kpi-icon">📢</div></div>
      <div class="kpi-value">${fmt$(ta)}</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Avg Unemployment</div><div class="kpi-icon">👥</div></div>
      <div class="kpi-value">${au}%</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Peak Sales</div><div class="kpi-icon">🔝</div></div>
      <div class="kpi-value">${maxS.toLocaleString()}</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Lowest Sales</div><div class="kpi-icon">🔻</div></div>
      <div class="kpi-value">${minS.toLocaleString()}</div></div>`;
  const recC = data.filter(d => d.Recession === 1).length; const nrC = data.filter(d => d.Recession === 0).length;
  document.getElementById('auto-stat-bar').innerHTML = `
    <div class="stat-item"><span class="stat-dot" style="background:#3fb950"></span><span class="stat-label">Normal:</span><span class="stat-val">${nrC}</span></div>
    <div class="stat-item"><span class="stat-dot" style="background:#f85149"></span><span class="stat-label">Recession:</span><span class="stat-val">${recC}</span></div>
    <div class="stat-item"><span class="stat-dot" style="background:#58a6ff"></span><span class="stat-label">Types:</span><span class="stat-val">${[...new Set(data.map(d => d.Vehicle_Type))].length}</span></div>
    <div class="stat-item"><span class="stat-dot" style="background:#d29922"></span><span class="stat-label">Years:</span><span class="stat-val">${[...new Set(data.map(d => d.Year))].length}</span></div>`;
}

function renderAutoCharts() {
  const data = filteredAuto(); if (!data.length) return;
  const sorted = [...data].sort((a, b) => new Date(a.Date) - new Date(b.Date));
  const types = [...new Set(data.map(d => d.Vehicle_Type))];

  mkChart('chart-auto-line', 'line', {
    data: {
      labels: sorted.map(d => d.Date), datasets: [{
        label: 'Sales', data: sorted.map(d => d.Automobile_Sales),
        borderColor: s(C.blue), backgroundColor: a(C.blue, .12), fill: true, tension: .4, pointRadius: 5, pointHoverRadius: 9,
        pointBackgroundColor: sorted.map(d => d.Recession ? s(C.red) : s(C.blue))
      }]
    }, options: cOpts()
  });

  const avgByType = types.map(t => { const it = data.filter(d => d.Vehicle_Type === t); return it.reduce((s, d) => s + d.Automobile_Sales, 0) / it.length; });
  mkChart('chart-auto-bar', 'bar', {
    data: {
      labels: types, datasets: [{
        label: 'Avg Sales', data: avgByType,
        backgroundColor: types.map((_, i) => PALA[i % 7]), borderColor: types.map((_, i) => PAL[i % 7]), borderWidth: 2
      }]
    }, options: cOpts()
  });

  const adByType = types.map(t => data.filter(d => d.Vehicle_Type === t).reduce((s, d) => s + d.Advertising_Expenditure, 0));
  mkChart('chart-auto-pie', 'doughnut', {
    data: { labels: types, datasets: [{ data: adByType, backgroundColor: PAL, borderWidth: 0, hoverOffset: 10 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '55%', plugins: { legend: { position: 'bottom' }, tooltip: { ...tipStyle, callbacks: { label: ctx => `${ctx.label}: ${fmt$(ctx.raw)}` } } } }
  });

  mkChart('chart-auto-scatter', 'scatter', {
    data: {
      datasets: [{
        label: 'Sales vs Unemployment',
        data: data.map(d => ({ x: d.unemployment_rate, y: d.Automobile_Sales })),
        backgroundColor: data.map(d => d.Recession ? s(C.red) : s(C.cyan)), pointRadius: 8, pointHoverRadius: 12
      }]
    },
    options: cOpts({ scales: { x: { title: { display: true, text: 'Unemployment%' } }, y: { title: { display: true, text: 'Sales' } } } })
  });

  // Radar
  const mxS = Math.max(...types.map(t => data.filter(d => d.Vehicle_Type === t).reduce((s, d) => s + d.Automobile_Sales, 0))) || 1;
  const mxA = Math.max(...types.map(t => data.filter(d => d.Vehicle_Type === t).reduce((s, d) => s + d.Advertising_Expenditure, 0))) || 1;
  mkChart('chart-auto-radar', 'radar', {
    data: {
      labels: types, datasets: [
        {
          label: 'Sales', data: types.map(t => (data.filter(d => d.Vehicle_Type === t).reduce((s, d) => s + d.Automobile_Sales, 0) / mxS * 100).toFixed(1)),
          borderColor: s(C.blue), backgroundColor: a(C.blue, .15), pointBackgroundColor: s(C.blue)
        },
        {
          label: 'Ad Spend', data: types.map(t => (data.filter(d => d.Vehicle_Type === t).reduce((s, d) => s + d.Advertising_Expenditure, 0) / mxA * 100).toFixed(1)),
          borderColor: s(C.purple), backgroundColor: a(C.purple, .15), pointBackgroundColor: s(C.purple)
        }
      ]
    }, options: { responsive: true, maintainAspectRatio: false, scales: { r: { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { display: false }, pointLabels: { color: '#8b949e', font: { size: 11 } } } }, plugins: { legend: { position: 'top' }, tooltip: tipStyle } }
  });

  const years = [...new Set(data.map(d => d.Year))].sort();
  mkChart('chart-auto-yearly', 'bar', {
    data: {
      labels: years.map(String), datasets: [
        { label: 'Total Sales', data: years.map(y => data.filter(d => d.Year === y).reduce((s, d) => s + d.Automobile_Sales, 0)), backgroundColor: a(C.cyan, .5), borderColor: s(C.cyan), borderWidth: 2 },
        { label: 'Ad Spend (÷10)', data: years.map(y => data.filter(d => d.Year === y).reduce((s, d) => s + d.Advertising_Expenditure, 0) / 10), backgroundColor: a(C.orange, .5), borderColor: s(C.orange), borderWidth: 2 }
      ]
    }, options: cOpts()
  });

  const recT = [...new Set(autoData.map(d => d.Vehicle_Type))]; const recD = autoData.filter(d => d.Recession === 1), nrD = autoData.filter(d => d.Recession === 0);
  mkChart('chart-auto-recession', 'bar', {
    data: {
      labels: recT, datasets: [
        {
          label: 'Non-Recession', data: recT.map(t => { const it = nrD.filter(d => d.Vehicle_Type === t); return it.length ? it.reduce((s, d) => s + d.Automobile_Sales, 0) / it.length : 0; }),
          backgroundColor: a(C.green, .5), borderColor: s(C.green), borderWidth: 2
        },
        {
          label: 'Recession', data: recT.map(t => { const it = recD.filter(d => d.Vehicle_Type === t); return it.length ? it.reduce((s, d) => s + d.Automobile_Sales, 0) / it.length : 0; }),
          backgroundColor: a(C.red, .5), borderColor: s(C.red), borderWidth: 2
        }]
    }, options: cOpts()
  });
}

// ═══════ TRADE (from dynamic data) ═══════
function renderTradeKPIs() {
  const td = computeTrade(); if (!td.length) { document.getElementById('trade-kpis').innerHTML = '<p style="color:var(--text-muted)">No trade data loaded</p>'; return; }
  const tb = td.reduce((s, d) => s + d.base2030, 0); const t5 = td.reduce((s, d) => s + d.tariff5, 0); const t0 = td.reduce((s, d) => s + d.tariff0, 0);
  const topP = td.sort((a, b) => b.base2030 - a.base2030)[0];
  document.getElementById('trade-kpis').innerHTML = `
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Base 2030</div><div class="kpi-icon">📊</div></div>
      <div class="kpi-value">${fmtT(tb)}</div><div class="kpi-change neutral">No tariff change</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">5% Tariff</div><div class="kpi-icon">📈</div></div>
      <div class="kpi-value">${fmtT(t5)}</div><div class="kpi-change positive">↑ ${((t5 - tb) / tb * 100).toFixed(1)}%</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">0% Tariff</div><div class="kpi-icon">🚀</div></div>
      <div class="kpi-value">${fmtT(t0)}</div><div class="kpi-change positive">↑ ${((t0 - tb) / tb * 100).toFixed(1)}%</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Top Product</div><div class="kpi-icon">🏆</div></div>
      <div class="kpi-value">${fmtB(topP.base2030)}</div><div class="kpi-change positive">${topP.Product_Label || ''}</div></div>`;
}

function renderTradeCharts() {
  const td = computeTrade().sort((a, b) => b.base2030 - a.base2030); if (!td.length) return;
  const top10 = td.slice(0, 10); const lbl = d => d.Product_Label || d.label || '';

  mkChart('chart-trade-hist', 'bar', {
    data: {
      labels: top10.map(lbl), datasets: [
        { label: '2022', data: top10.map(d => d.y2022 / 1e9), backgroundColor: a(C.blue, .5), borderColor: s(C.blue), borderWidth: 2 },
        { label: '2023', data: top10.map(d => d.y2023 / 1e9), backgroundColor: a(C.purple, .5), borderColor: s(C.purple), borderWidth: 2 },
        { label: '2024', data: top10.map(d => d.y2024 / 1e9), backgroundColor: a(C.cyan, .5), borderColor: s(C.cyan), borderWidth: 2 }
      ]
    }, options: cOpts({ scales: { x: { ticks: { font: { size: 9 } } }, y: { title: { display: true, text: 'Billion USD' } } } })
  });

  mkChart('chart-trade-forecast', 'bar', {
    data: {
      labels: top10.map(lbl), datasets: [
        { label: 'Base 2030', data: top10.map(d => d.base2030 / 1e9), backgroundColor: a(C.blue, .4), borderColor: s(C.blue), borderWidth: 2 },
        { label: '5% Tariff', data: top10.map(d => d.tariff5 / 1e9), backgroundColor: a(C.orange, .4), borderColor: s(C.orange), borderWidth: 2 },
        { label: '0% Tariff', data: top10.map(d => d.tariff0 / 1e9), backgroundColor: a(C.green, .4), borderColor: s(C.green), borderWidth: 2 }
      ]
    }, options: cOpts({ indexAxis: 'y', scales: { x: { title: { display: true, text: 'Billion USD' } }, y: { ticks: { font: { size: 9 } } } } })
  });

  const top8 = td.slice(0, 8); const other = td.slice(8).reduce((s, d) => s + d.base2030, 0);
  mkChart('chart-trade-pie', 'doughnut', {
    data: {
      labels: [...top8.map(lbl), 'Others'],
      datasets: [{ data: [...top8.map(d => d.base2030 / 1e9), other / 1e9], backgroundColor: [...PAL, 'rgba(100,116,139,.4)'], borderWidth: 0, hoverOffset: 10 }]
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: '55%', plugins: { legend: { position: 'bottom', labels: { font: { size: 10 } } }, tooltip: { ...tipStyle, callbacks: { label: ctx => `${ctx.label}: ${ctx.raw.toFixed(2)}B` } } } }
  });

  // Aggregate trend — find TOTAL row
  const totalRow = tradeData.find(d => String(d.Product_Code) === 'TOTAL');
  const tb = td.reduce((s, d) => s + d.base2030, 0); const t5 = td.reduce((s, d) => s + d.tariff5, 0); const t0 = td.reduce((s, d) => s + d.tariff0, 0);
  if (totalRow) {
    mkChart('chart-trade-trend', 'line', {
      data: {
        labels: ['2022', '2023', '2024', '2030 Base', '2030(5%)', '2030(0%)'],
        datasets: [{
          label: 'Total D-8 Trade', data: [(totalRow.World_Export_2022 || 0) / 1e3, (totalRow.World_Export_2023 || 0) / 1e3, (totalRow.World_Export_2024 || 0) / 1e3, tb / 1e9, t5 / 1e9, t0 / 1e9],
          borderColor: s(C.blue), backgroundColor: a(C.blue, .08), fill: true, tension: .35, pointRadius: 7, pointHoverRadius: 11,
          pointBackgroundColor: [s(C.blue), s(C.blue), s(C.blue), s(C.purple), s(C.orange), s(C.green)]
        }]
      },
      options: cOpts({ scales: { y: { title: { display: true, text: 'Billion USD' } } } })
    });
  }

  // YoY Growth
  mkChart('chart-trade-growth', 'bar', {
    data: {
      labels: top10.map(lbl), datasets: [
        {
          label: '22→23 %', data: top10.map(d => d.y2022 ? ((d.y2023 / d.y2022 - 1) * 100).toFixed(1) : 0),
          backgroundColor: top10.map(d => d.y2022 && d.y2023 / d.y2022 >= 1 ? a(C.green, .5) : a(C.red, .5)),
          borderColor: top10.map(d => d.y2022 && d.y2023 / d.y2022 >= 1 ? s(C.green) : s(C.red)), borderWidth: 2
        },
        {
          label: '23→24 %', data: top10.map(d => d.y2023 ? ((d.y2024 / d.y2023 - 1) * 100).toFixed(1) : 0),
          backgroundColor: top10.map(d => d.y2023 && d.y2024 / d.y2023 >= 1 ? a(C.cyan, .5) : a(C.orange, .5)),
          borderColor: top10.map(d => d.y2023 && d.y2024 / d.y2023 >= 1 ? s(C.cyan) : s(C.orange)), borderWidth: 2
        }
      ]
    }, options: cOpts({ scales: { x: { ticks: { font: { size: 9 } } }, y: { title: { display: true, text: 'Growth %' } } } })
  });

  // Radar
  const top6 = td.slice(0, 6); const mxV = Math.max(...top6.map(d => d.base2030)) || 1;
  mkChart('chart-trade-radar', 'radar', {
    data: {
      labels: top6.map(lbl), datasets: [
        { label: 'Base 2030', data: top6.map(d => (d.base2030 / mxV * 100).toFixed(1)), borderColor: s(C.blue), backgroundColor: a(C.blue, .12), pointBackgroundColor: s(C.blue) },
        { label: '0% Tariff', data: top6.map(d => (d.tariff0 / mxV * 100).toFixed(1)), borderColor: s(C.green), backgroundColor: a(C.green, .12), pointBackgroundColor: s(C.green) }
      ]
    }, options: { responsive: true, maintainAspectRatio: false, scales: { r: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { display: false }, pointLabels: { color: '#8b949e', font: { size: 10 } } } }, plugins: { legend: { position: 'top' }, tooltip: tipStyle } }
  });

  // Sensitivity
  const els = []; const sn5 = []; const sn0 = [];
  for (let e = -5; e <= -1; e += .5) { els.push(e); sn5.push(tb * Math.exp(e * (.05 - GM.currentTariff)) / 1e12); sn0.push(tb * Math.exp(e * (0 - GM.currentTariff)) / 1e12); }
  mkChart('chart-trade-sensitivity', 'line', {
    data: {
      labels: els.map(e => e.toFixed(1)), datasets: [
        { label: '5% Tariff', data: sn5, borderColor: s(C.orange), backgroundColor: a(C.orange, .08), fill: true, tension: .3, pointRadius: 5 },
        { label: '0% Tariff', data: sn0, borderColor: s(C.green), backgroundColor: a(C.green, .08), fill: true, tension: .3, pointRadius: 5 }
      ]
    }, options: cOpts({ scales: { x: { title: { display: true, text: 'Elasticity (τ)' } }, y: { title: { display: true, text: 'Trillion USD' } } } })
  });
}

// ═══════ MANAGEMENT ═══════
function getPerPage() { return parseInt(document.getElementById('rows-per-page').value) || 10; }
function getMgmtFiltered() {
  const search = document.getElementById('table-search').value.toLowerCase();
  const type = document.getElementById('mgmt-filter-type').value; const rec = document.getElementById('mgmt-filter-recession').value;
  return autoData.filter(d => {
    if (type !== 'all' && d.Vehicle_Type !== type) return false;
    if (rec !== 'all' && String(d.Recession) !== rec) return false;
    if (search && !Object.values(d).join(' ').toLowerCase().includes(search)) return false; return true;
  });
}

function renderTable() {
  const filtered = getMgmtFiltered(); let sorted = [...filtered];
  if (sortCol) sorted.sort((a, b) => {
    let va = a[sortCol], vb = b[sortCol];
    if (typeof va === 'number') return sortAsc ? va - vb : vb - va; return sortAsc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
  });
  const pp = getPerPage(); const tp = Math.max(1, Math.ceil(sorted.length / pp));
  if (currentPage > tp) currentPage = tp; const st = (currentPage - 1) * pp; const page = sorted.slice(st, st + pp);
  const tbody = document.getElementById('table-body');
  if (!page.length) {
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;padding:40px;color:var(--text-muted)">📭 No records</td></tr>`;
  } else {
    tbody.innerHTML = page.map((d, idx) => {
      const oi = autoData.indexOf(d); const gi = st + idx + 1;
      const chk = selectedRows.has(oi) ? 'checked' : ''; const sel = selectedRows.has(oi) ? 'selected' : '';
      const badge = d.Recession ? `<span class="badge badge-danger">Recession</span>` : `<span class="badge badge-success">Normal</span>`;
      return `<tr class="${sel}"><td class="col-check"><input type="checkbox" data-idx="${oi}" ${chk} class="row-check"/></td>
      <td class="col-num">${gi}</td><td>${d.Date}</td><td>${d.Year}</td><td>${d.Month}</td><td>${d.Vehicle_Type}</td>
      <td>${d.Automobile_Sales.toLocaleString()}</td><td>${fmt$(d.Advertising_Expenditure)}</td><td>${d.unemployment_rate}%</td>
      <td>${badge}</td><td><div class="table-actions">
        <button class="btn-icon edit" onclick="openEditModal(${oi})" title="Edit">✏️</button>
        <button class="btn-icon duplicate" onclick="duplicateRecord(${oi})" title="Duplicate">📋</button>
        <button class="btn-icon delete" onclick="deleteRecord(${oi})" title="Delete">🗑️</button>
      </div></td></tr>`;
    }).join('');
  }
  document.getElementById('table-info').textContent = `Showing ${st + 1}–${Math.min(st + pp, sorted.length)} of ${sorted.length} (${autoData.length} total)`;
  // Pagination
  const pag = document.getElementById('pagination'); let ph = '';
  ph += `<button class="page-btn" onclick="goPage(${currentPage - 1})" ${currentPage <= 1 ? 'disabled' : ''}>◀</button>`;
  for (let i = 1; i <= tp; i++) {
    if (tp > 7 && i > 2 && i < tp - 1 && Math.abs(i - currentPage) > 1) { if (i === 3 || i === tp - 2) ph += `<span style="color:var(--text-muted);padding:0 4px">…</span>`; continue; }
    ph += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="goPage(${i})">${i}</button>`;
  }
  ph += `<button class="page-btn" onclick="goPage(${currentPage + 1})" ${currentPage >= tp ? 'disabled' : ''}>▶</button>`; pag.innerHTML = ph;
  updateBulkBar();
  document.querySelectorAll('.row-check').forEach(cb => cb.addEventListener('change', e => {
    const idx = parseInt(e.target.dataset.idx); if (e.target.checked) selectedRows.add(idx); else selectedRows.delete(idx);
    updateBulkBar(); e.target.closest('tr').classList.toggle('selected', e.target.checked);
  }));
  renderMgmtStats(filtered);
}
function renderMgmtStats(f) {
  const ts = f.reduce((s, d) => s + d.Automobile_Sales, 0); const ta = f.reduce((s, d) => s + d.Advertising_Expenditure, 0);
  const avg = f.length ? Math.round(ts / f.length) : 0; const med = f.length ? [...f].sort((a, b) => a.Automobile_Sales - b.Automobile_Sales)[Math.floor(f.length / 2)].Automobile_Sales : 0;
  document.getElementById('mgmt-stats').innerHTML = `
    <div class="stat-item"><span class="stat-dot" style="background:#58a6ff"></span><span class="stat-label">Σ Sales:</span><span class="stat-val">${ts.toLocaleString()}</span></div>
    <div class="stat-item"><span class="stat-dot" style="background:#a371f7"></span><span class="stat-label">Σ Ad:</span><span class="stat-val">${fmt$(ta)}</span></div>
    <div class="stat-item"><span class="stat-dot" style="background:#3ddbd9"></span><span class="stat-label">Avg:</span><span class="stat-val">${avg}</span></div>
    <div class="stat-item"><span class="stat-dot" style="background:#d29922"></span><span class="stat-label">Median:</span><span class="stat-val">${med}</span></div>
    <div class="stat-item"><span class="stat-dot" style="background:#3fb950"></span><span class="stat-label">Selected:</span><span class="stat-val">${selectedRows.size}</span></div>`;
}
function goPage(p) {
  const pp = getPerPage(); const total = getMgmtFiltered().length; const tp = Math.max(1, Math.ceil(total / pp));
  currentPage = Math.max(1, Math.min(tp, p)); renderTable();
}
function updateBulkBar() {
  const bar = document.getElementById('bulk-bar'); const cnt = document.getElementById('bulk-count');
  cnt.textContent = selectedRows.size; bar.classList.toggle('visible', selectedRows.size > 0);
  document.getElementById('select-all').checked = selectedRows.size > 0 && selectedRows.size === autoData.length;
}

// ── CRUD ──
function openAddModal() {
  editIndex = -1; document.getElementById('modal-title').textContent = '➕ Add New Record';
  ['form-date', 'form-sales', 'form-adspend', 'form-unemp'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('form-vehicle-type').value = 'Supermini'; document.getElementById('form-recession').value = '0';
  document.getElementById('modal-overlay').classList.add('active');
}
function openEditModal(idx) {
  editIndex = idx; const d = autoData[idx]; document.getElementById('modal-title').textContent = '✏️ Edit Record';
  document.getElementById('form-date').value = d.Date; document.getElementById('form-vehicle-type').value = d.Vehicle_Type;
  document.getElementById('form-sales').value = d.Automobile_Sales; document.getElementById('form-adspend').value = d.Advertising_Expenditure;
  document.getElementById('form-unemp').value = d.unemployment_rate; document.getElementById('form-recession').value = String(d.Recession);
  document.getElementById('modal-overlay').classList.add('active');
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('active'); }
function saveRecord() {
  const date = document.getElementById('form-date').value;
  if (!date) { toast('Please enter a date', 'error'); return; }
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; const d = new Date(date);
  const rec = {
    Date: date, Recession: parseInt(document.getElementById('form-recession').value),
    Automobile_Sales: parseInt(document.getElementById('form-sales').value) || 0, Vehicle_Type: document.getElementById('form-vehicle-type').value,
    Advertising_Expenditure: parseInt(document.getElementById('form-adspend').value) || 0, unemployment_rate: parseFloat(document.getElementById('form-unemp').value) || 0,
    Month: months[d.getMonth()], Year: d.getFullYear()
  };
  if (editIndex >= 0) { autoData[editIndex] = rec; toast('Record updated', 'success'); logActivity('Record updated', '#58a6ff'); }
  else { autoData.push(rec); toast('Record added', 'success'); logActivity('New record added', '#3fb950'); }
  closeModal(); refreshAll();
}
function duplicateRecord(idx) { autoData.push({ ...autoData[idx] }); toast('Record duplicated', 'info'); logActivity('Record duplicated', '#a371f7'); refreshAll(); }
async function deleteRecord(idx) {
  const ok = await showConfirm('Delete Record', 'Delete this record?', '🗑️');
  if (!ok) return; autoData.splice(idx, 1); selectedRows.delete(idx); toast('Record deleted', 'warning'); logActivity('Record deleted', '#f85149'); refreshAll();
}
async function bulkDelete() {
  if (!selectedRows.size) return;
  const ok = await showConfirm('Bulk Delete', `Delete ${selectedRows.size} selected records?`, '🗑️');
  if (!ok) return; const idxs = [...selectedRows].sort((a, b) => b - a); idxs.forEach(i => autoData.splice(i, 1));
  selectedRows.clear(); toast(`${idxs.length} records deleted`, 'warning'); logActivity(`Bulk deleted ${idxs.length} records`, '#f85149'); refreshAll();
}

// ── Import/Export ──
function exportCSV() {
  const h = ['Date', 'Recession', 'Automobile_Sales', 'Vehicle_Type', 'Advertising_Expenditure', 'unemployment_rate', 'Month', 'Year'];
  const csv = [h.join(','), ...autoData.map(d => h.map(k => d[k]).join(','))].join('\n');
  dl(csv, 'automobile_sales_export.csv', 'text/csv'); toast('CSV exported', 'success'); logActivity('Exported CSV', '#3ddbd9');
}
function exportJSON() {
  dl(JSON.stringify(autoData, null, 2), 'automobile_sales_export.json', 'application/json');
  toast('JSON exported', 'success'); logActivity('Exported JSON', '#3ddbd9');
}
function dl(c, n, t) { const b = new Blob([c], { type: t }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); URL.revokeObjectURL(a.href); }
function importCSV(file) {
  const reader = new FileReader(); reader.onload = e => {
    try {
      const data = parseAutoCSV(e.target.result);
      if (data.length) { autoData.push(...data); toast(`Imported ${data.length} records`, 'success'); logActivity(`Imported ${data.length} CSV records`, '#3fb950'); refreshAll(); }
    }
    catch (err) { toast('Failed to parse CSV', 'error'); }
  }; reader.readAsText(file);
}

// ═══════ REPORTS ═══════
function renderReports() {
  if (!autoData.length) return;
  const types = [...new Set(autoData.map(d => d.Vehicle_Type))]; const years = [...new Set(autoData.map(d => d.Year))].sort();
  const totalSales = autoData.reduce((s, d) => s + d.Automobile_Sales, 0); const totalAd = autoData.reduce((s, d) => s + d.Advertising_Expenditure, 0);
  document.getElementById('report-kpis').innerHTML = `
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Unique Years</div><div class="kpi-icon">📅</div></div><div class="kpi-value">${years.length}</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Vehicle Types</div><div class="kpi-icon">🚗</div></div><div class="kpi-value">${types.length}</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Ad/Sale Ratio</div><div class="kpi-icon">💰</div></div><div class="kpi-value">${totalSales ? (totalAd / totalSales).toFixed(1) : 0}×</div></div>
    <div class="kpi-card"><div class="kpi-header"><div class="kpi-label">Records</div><div class="kpi-icon">📊</div></div><div class="kpi-value">${autoData.length}</div></div>`;
  const dsS = types.map((t, i) => ({
    label: t, data: years.map(y => autoData.filter(d => d.Year === y && d.Vehicle_Type === t).reduce((s, d) => s + d.Automobile_Sales, 0)),
    backgroundColor: PALA[i % 7], borderColor: PAL[i % 7], borderWidth: 1
  }));
  mkChart('chart-rpt-stacked', 'bar', { data: { labels: years.map(String), datasets: dsS }, options: cOpts({ scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: 'Sales' } } } }) });
  mkChart('chart-rpt-correlation', 'scatter', {
    data: {
      datasets: [{
        label: 'Ad Spend vs Sales', data: autoData.map(d => ({ x: d.Advertising_Expenditure, y: d.Automobile_Sales })),
        backgroundColor: autoData.map((_, i) => PAL[i % 7]), pointRadius: 8, pointHoverRadius: 12
      }]
    }, options: cOpts({ scales: { x: { title: { display: true, text: 'Ad Expenditure ($)' } }, y: { title: { display: true, text: 'Sales' } } } })
  });
  const recAvg = d => { const r = autoData.filter(x => x.Recession === d); return r.length ? r.reduce((s, x) => s + x.unemployment_rate, 0) / r.length : 0; };
  mkChart('chart-rpt-unemp', 'bar', {
    data: {
      labels: ['Non-Recession', 'Recession'], datasets: [{
        label: 'Avg Unemployment%',
        data: [recAvg(0).toFixed(1), recAvg(1).toFixed(1)], backgroundColor: [a(C.green, .5), a(C.red, .5)], borderColor: [s(C.green), s(C.red)], borderWidth: 2
      }]
    }, options: cOpts({ plugins: { legend: { display: false } } })
  });
  mkChart('chart-rpt-polar', 'polarArea', {
    data: {
      labels: types, datasets: [{
        data: types.map(t => autoData.filter(d => d.Vehicle_Type === t).reduce((s, d) => s + d.Automobile_Sales, 0)),
        backgroundColor: PALA, borderColor: PAL, borderWidth: 2
      }]
    }, options: {
      responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { font: { size: 10 } } }, tooltip: tipStyle },
      scales: { r: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { display: false } } }
    }
  });
}

// ═══════ NAV & INIT ═══════
function setupNav() {
  document.querySelectorAll('.nav-item[data-section]').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      item.classList.add('active'); document.querySelectorAll('.dashboard-section').forEach(s => s.classList.remove('active'));
      const t = document.getElementById('section-' + item.dataset.section); if (t) t.classList.add('active');
    });
  });
}
function setupTableSort() {
  document.querySelectorAll('.data-table th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort; document.querySelectorAll('.data-table th').forEach(h => { h.classList.remove('sorted-asc', 'sorted-desc'); });
      if (sortCol === col) sortAsc = !sortAsc; else { sortCol = col; sortAsc = true; } th.classList.add(sortAsc ? 'sorted-asc' : 'sorted-desc'); renderTable();
    });
  });
}
function updateClock() {
  const now = new Date(); document.getElementById('clock').textContent = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  document.getElementById('date-display').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
}
function refreshAll() {
  renderOverview(); renderAutoKPIs(); renderAutoCharts(); renderTable(); renderReports();
  document.getElementById('badge-auto-count').textContent = autoData.length;
}

async function init() {
  logActivity('Dashboard initializing...', '#58a6ff');

  // Load all data dynamically from files
  await loadAllData();

  populateFilters(); setupNav(); setupTableSort(); updateClock(); setInterval(updateClock, 30000);
  logActivity('Dashboard ready!', '#3fb950');

  refreshAll(); renderTradeKPIs(); renderTradeCharts();

  ['auto-filter-type', 'auto-filter-recession', 'auto-filter-year'].forEach(id =>
    document.getElementById(id).addEventListener('change', () => { renderAutoKPIs(); renderAutoCharts(); }));
  ['table-search', 'mgmt-filter-type', 'mgmt-filter-recession'].forEach(id => {
    const el = document.getElementById(id); el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => { currentPage = 1; renderTable(); });
  });
  document.getElementById('rows-per-page').addEventListener('change', () => { currentPage = 1; renderTable(); });
  document.getElementById('btn-add-record').addEventListener('click', openAddModal);
  document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
  document.getElementById('btn-export-json').addEventListener('click', exportJSON);
  document.getElementById('btn-modal-cancel').addEventListener('click', closeModal);
  document.getElementById('btn-modal-save').addEventListener('click', saveRecord);
  document.getElementById('modal-overlay').addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
  document.getElementById('select-all').addEventListener('change', e => {
    if (e.target.checked) autoData.forEach((_, i) => selectedRows.add(i)); else selectedRows.clear(); renderTable();
  });
  document.getElementById('btn-bulk-delete').addEventListener('click', bulkDelete);
  document.getElementById('btn-bulk-deselect').addEventListener('click', () => { selectedRows.clear(); renderTable(); });
  document.getElementById('btn-import-csv').addEventListener('click', () => document.getElementById('csv-import-input').click());
  document.getElementById('csv-import-input').addEventListener('change', e => { if (e.target.files[0]) importCSV(e.target.files[0]); e.target.value = ''; });
  document.getElementById('btn-confirm-cancel').addEventListener('click', () => { document.getElementById('confirm-overlay').classList.remove('active'); if (confirmResolve) confirmResolve(false); });
  document.getElementById('btn-confirm-ok').addEventListener('click', () => { document.getElementById('confirm-overlay').classList.remove('active'); if (confirmResolve) confirmResolve(true); });
}
document.addEventListener('DOMContentLoaded', init);
