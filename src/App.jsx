import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Copy,
  BookmarkPlus,
  Moon,
  Sun,
  SlidersHorizontal,
  RotateCcw,
  CalendarRange,
  Calendar,
  TrendingUp,
  Wallet,
  Bookmark,
  ArrowUpRight,
  Trash2,
  X,
} from 'lucide-react';
import Chart from 'chart.js/auto';

const STORAGE_KEY = 'capitalcalc_saved_scenarios_v1';
const THEME_KEY = 'capitalcalc_theme';

const CURRENCIES = [
  { code: 'NPR', symbol: 'Rs.', label: 'NPR (Rs.)' },
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
];

const PRINCIPAL_PRESETS = [
  { label: '50K', value: 50000 },
  { label: '1L / 100K', value: 100000 },
  { label: '5L / 500K', value: 500000 },
  { label: '10L / 1M', value: 1000000 },
  { label: '25L / 2.5M', value: 2500000 },
];

const DAY_PRESETS = [2, 6, 11, 30, 90, 365];

const BS_MONTHS_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

const BS_MONTHS_NE = [
  'वैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
];

// Anchor: 2026-12-22 AD = 2083 Poush 7 BS (UTC midnight math to avoid TZ drift)
const ANCHOR_AD_MS = Date.UTC(2026, 11, 22);
const ANCHOR_BS = { year: 2083, month: 9, day: 7 };

const BS_MONTH_DAYS = {
  2080: [31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2082: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 32, 30, 30, 29, 30, 29, 30, 30],
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2086: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
};

function getBsMonthLength(year, monthIndex0) {
  const table = BS_MONTH_DAYS[year];
  if (table && table[monthIndex0]) return table[monthIndex0];
  return 30;
}

function parseIsoToUtcMs(iso) {
  const parts = String(iso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ANCHOR_AD_MS;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(iso, days) {
  const ms = parseIsoToUtcMs(iso) + Math.round(days) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function diffDaysIso(startIso, endIso) {
  return Math.max(
    1,
    Math.round((parseIsoToUtcMs(endIso) - parseIsoToUtcMs(startIso)) / 86_400_000)
  );
}

function bsToYearMonthOffset(year, month0) {
  let days = 0;
  if (year >= ANCHOR_BS.year) {
    for (let y = ANCHOR_BS.year; y < year; y += 1) {
      for (let m = 0; m < 12; m += 1) days += getBsMonthLength(y, m);
    }
  } else {
    for (let y = year; y < ANCHOR_BS.year; y += 1) {
      for (let m = 0; m < 12; m += 1) days -= getBsMonthLength(y, m);
    }
  }
  for (let m = 0; m < month0; m += 1) days += getBsMonthLength(year, m);
  return days;
}

function adIsoToBs(iso) {
  try {
    const deltaDays = Math.round((parseIsoToUtcMs(iso) - ANCHOR_AD_MS) / 86_400_000);
    let year = ANCHOR_BS.year;
    let month0 = ANCHOR_BS.month - 1;
    let day = ANCHOR_BS.day + deltaDays;

    while (day > getBsMonthLength(year, month0)) {
      day -= getBsMonthLength(year, month0);
      month0 += 1;
      if (month0 > 11) {
        month0 = 0;
        year += 1;
      }
    }
    while (day < 1) {
      month0 -= 1;
      if (month0 < 0) {
        month0 = 11;
        year -= 1;
      }
      day += getBsMonthLength(year, month0);
    }
    return { year, month: month0 + 1, day };
  } catch {
    return { ...ANCHOR_BS };
  }
}

function bsToAdIso(bs) {
  try {
    const targetOffset = bsToYearMonthOffset(bs.year, bs.month - 1) + (bs.day - 1);
    const anchorOffset =
      bsToYearMonthOffset(ANCHOR_BS.year, ANCHOR_BS.month - 1) + (ANCHOR_BS.day - 1);
    return new Date(ANCHOR_AD_MS + (targetOffset - anchorOffset) * 86_400_000)
      .toISOString()
      .slice(0, 10);
  } catch {
    return todayIso();
  }
}

function toNepaliDigits(value) {
  const map = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  return String(value).replace(/\d/g, (d) => map[Number(d)]);
}

function formatBsShort(iso, lang = 'en') {
  const bs = adIsoToBs(iso);
  const m = lang === 'ne' ? BS_MONTHS_NE[bs.month - 1] : BS_MONTHS_EN[bs.month - 1];
  return lang === 'ne'
    ? `${toNepaliDigits(bs.year)} ${m} ${toNepaliDigits(bs.day)}`
    : `${bs.year} ${m} ${bs.day}`;
}

const DEFAULT_STATE = {
  principal: '',
  currency: 'NPR',
  currencySymbol: 'Rs.',
  rate: '',
  interestType: 'simple',
  compoundFreq: 12,
  duration: '',
  durationUnit: 'days',
  dayBasis: 365,
  scheduleView: 'daily',
  calendarMode: 'BS', // 'BS' default, 'AD' toggle
  bsLang: 'en',
};

function BsPickerRow({ isoValue, onChangeIso, lang, isDark }) {
  const bs = useMemo(() => adIsoToBs(isoValue), [isoValue]);
  const maxDays = getBsMonthLength(bs.year, bs.month - 1);
  const years = useMemo(() => Array.from({ length: 7 }, (_, i) => 2080 + i), []);

  const updateBs = (next) => {
    const safeDay = Math.min(Math.max(1, next.day), getBsMonthLength(next.year, next.month - 1));
    onChangeIso(bsToAdIso({ ...next, day: safeDay }));
  };

  const selCls = `min-w-0 rounded-lg border px-2 py-2 text-xs sm:text-sm font-medium tabular-nums outline-none focus:ring-2 focus:ring-indigo-500 ${
    isDark
      ? 'bg-slate-900 border-slate-700 text-slate-100'
      : 'bg-white border-slate-200 text-slate-900'
  }`;

  return (
    <div className="grid grid-cols-[4.75rem_minmax(0,1fr)_3.75rem] gap-1.5">
      <select
        aria-label="BS Year"
        value={bs.year}
        onChange={(e) => updateBs({ ...bs, year: Number(e.target.value) })}
        className={selCls}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {lang === 'ne' ? toNepaliDigits(y) : y}
          </option>
        ))}
      </select>
      <select
        aria-label="BS Month"
        value={bs.month}
        onChange={(e) => updateBs({ ...bs, month: Number(e.target.value) })}
        className={selCls}
      >
        {(lang === 'ne' ? BS_MONTHS_NE : BS_MONTHS_EN).map((name, idx) => (
          <option key={name} value={idx + 1}>
            {name}
          </option>
        ))}
      </select>
      <select
        aria-label="BS Day"
        value={Math.min(bs.day, maxDays)}
        onChange={(e) => updateBs({ ...bs, day: Number(e.target.value) })}
        className={selCls}
      >
        {Array.from({ length: maxDays }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {lang === 'ne' ? toNepaliDigits(d) : d}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState(DEFAULT_STATE);
  const [isDark, setIsDark] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved) return saved === 'dark';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [showDateRange, setShowDateRange] = useState(false);
  const [startDate, setStartDate] = useState(todayIso);
  const [savedScenarios, setSavedScenarios] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [scenarioName, setScenarioName] = useState('');
  const [toast, setToast] = useState('');

  const chartCanvasRef = useRef(null);
  const chartInstanceRef = useRef(null);

useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {}
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedScenarios));
    } catch {}
  }, [savedScenarios]);

  const notify = (msg) => {
    setToast(msg);
    window.clearTimeout(window.__ccToast);
    window.__ccToast = window.setTimeout(() => setToast(''), 2400);
  };

  const formatMoney = (amount, symbol = state.currencySymbol) => {
    const safe = Number.isFinite(amount) ? amount : 0;
    return `${symbol} ${safe.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const calc = useMemo(() => {
    const P = Math.max(0, Number(state.principal) || 0);
    const r = Math.max(0, Number(state.rate) || 0) / 100;
    const basis = Number(state.dayBasis) || 365;
    const val = Math.max(1, Math.floor(Number(state.duration) || 1));
    const totalDays =
      state.durationUnit === 'days'
        ? val
        : state.durationUnit === 'months'
          ? Math.round(val * (basis / 12))
          : val * basis;
    const totalYears = totalDays / basis;
    const totalMonths = Math.max(1, Math.ceil(totalDays / (basis / 12)));
    const n = Number(state.compoundFreq) || 12;

    let yearlyInterest = 0;
    let monthlyInterest = 0;
    let dailyInterest = 0;
    let totalValue = P;
    let totalInterest = 0;
    let effectiveAnnualRate = r;

    if (state.interestType === 'simple') {
      yearlyInterest = P * r;
      monthlyInterest = yearlyInterest / 12;
      dailyInterest = yearlyInterest / basis;
      totalInterest = P * r * totalYears;
      totalValue = P + totalInterest;
    } else {
      effectiveAnnualRate = Math.pow(1 + r / n, n) - 1;
      yearlyInterest = P * effectiveAnnualRate;
      monthlyInterest = yearlyInterest / 12;
      dailyInterest = yearlyInterest / basis;
      totalValue = P * Math.pow(1 + r / n, n * totalYears);
      totalInterest = totalValue - P;
    }

    const dailySchedule = [];
    let prevCumDay = 0;
    const maxDailyRows = Math.min(totalDays, 60);
    for (let d = 1; d <= maxDailyRows; d += 1) {
      const tYears = d / basis;
      const endBalance =
        state.interestType === 'simple'
          ? P + P * r * tYears
          : P * Math.pow(1 + r / n, n * tYears);
      const newCum = endBalance - P;
      const iso = addDaysIso(startDate, d);
      dailySchedule.push({
        label:
          state.calendarMode === 'BS'
            ? `Day ${d} · ${formatBsShort(iso, state.bsLang)}`
            : `Day ${d}`,
        principal: P,
        periodInterest: newCum - prevCumDay,
        cumulativeInterest: newCum,
        endBalance,
      });
      prevCumDay = newCum;
    }
    if (totalDays > 60) {
      const iso = addDaysIso(startDate, totalDays);
      dailySchedule.push({
        label:
          state.calendarMode === 'BS'
            ? `Day ${totalDays} · ${formatBsShort(iso, state.bsLang)}`
            : `Day ${totalDays} (Final)`,
        principal: P,
        periodInterest: totalInterest - prevCumDay,
        cumulativeInterest: totalInterest,
        endBalance: totalValue,
      });
    }

    const monthlySchedule = [];
    let cumM = 0;
    for (let m = 1; m <= totalMonths; m += 1) {
      const daysAtEnd = Math.min(Math.round(m * (basis / 12)), totalDays);
      const tYears = daysAtEnd / basis;
      const endBalance =
        state.interestType === 'simple'
          ? P + P * r * tYears
          : P * Math.pow(1 + r / n, n * tYears);
      const newCum = endBalance - P;
      monthlySchedule.push({
        label: `Month ${m}`,
        principal: P,
        periodInterest: newCum - cumM,
        cumulativeInterest: newCum,
        endBalance,
      });
      cumM = newCum;
    }

    const yearlySchedule = [];
    const totalYearsCeil = Math.max(1, Math.ceil(totalDays / basis));
    let cumY = 0;
    for (let y = 1; y <= totalYearsCeil; y += 1) {
      const daysAtEnd = Math.min(y * basis, totalDays);
      const tYears = daysAtEnd / basis;
      const endBalance =
        state.interestType === 'simple'
          ? P + P * r * tYears
          : P * Math.pow(1 + r / n, n * tYears);
      const newCum = endBalance - P;
      yearlySchedule.push({
        label: `Year ${y}`,
        principal: P,
        periodInterest: newCum - cumY,
        cumulativeInterest: newCum,
        endBalance,
      });
      cumY = newCum;
    }

    return {
      P,
      basis,
      totalDays,
      effectiveAnnualRate,
      dailyInterest,
      monthlyInterest,
      yearlyInterest,
      totalInterest,
      totalValue,
      dailySchedule,
      monthlySchedule,
      yearlySchedule,
    };
  }, [state, startDate]);

  useEffect(() => {
    const canvas = chartCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const source =
      calc.totalDays > 1095
        ? calc.yearlySchedule
        : calc.totalDays > 60
          ? calc.monthlySchedule
          : calc.dailySchedule;

    const labels = ['Start', ...source.map((d) => d.label)];
    const principalData = [calc.P, ...source.map((d) => d.principal)];
    const interestData = [
      0,
      ...source.map((d) => Number(d.cumulativeInterest.toFixed(2))),
    ];

    const gridColor = isDark
      ? 'rgba(148, 163, 184, 0.14)'
      : 'rgba(148, 163, 184, 0.25)';
    const tickColor = isDark ? '#94a3b8' : '#64748b';

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    chartInstanceRef.current = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Principal',
            data: principalData,
            backgroundColor: '#6366f1',
            borderRadius: 4,
          },
          {
            label: 'Interest Earned',
            data: interestData,
            backgroundColor: '#10b981',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) => `${item.dataset.label}: ${formatMoney(item.raw)}`,
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            ticks: { color: tickColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
          },
          y: {
            stacked: true,
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              callback: (v) =>
                v >= 1_000_000
                  ? `${state.currencySymbol}${(v / 1_000_000).toFixed(1)}M`
                  : v >= 1000
                    ? `${state.currencySymbol}${(v / 1000).toFixed(0)}K`
                    : `${state.currencySymbol}${v}`,
            },
          },
        },
      },
    });

    return () => {
      chartInstanceRef.current?.destroy();
      chartInstanceRef.current = null;
    };
  }, [calc, isDark, state.currencySymbol]);

  const endDate = useMemo(
    () => addDaysIso(startDate, calc.totalDays),
    [startDate, calc.totalDays]
  );

  const activeSchedule =
    state.scheduleView === 'yearly'
      ? calc.yearlySchedule
      : state.scheduleView === 'monthly'
        ? calc.monthlySchedule
        : calc.dailySchedule;

  const copySummary = async () => {
    const text = [
      'Business Interest Calculation Summary',
      '------------------------------------',
      `Invested Amount: ${formatMoney(calc.P)}`,
      `Annual Rate: ${state.rate}% (${state.interestType})`,
      `Duration: ${calc.totalDays} days (${state.dayBasis}-day basis)`,
      `Daily Interest: ${formatMoney(calc.dailyInterest)}`,
      `Monthly Interest: ${formatMoney(calc.monthlyInterest)}`,
      `Yearly Interest: ${formatMoney(calc.yearlyInterest)}`,
      `Total Interest Earned: ${formatMoney(calc.totalInterest)}`,
      `Total Maturity Value: ${formatMoney(calc.totalValue)}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('Summary copied to clipboard');
    } catch {
      notify('Unable to copy summary');
    }
  };

  const handleSaveScenario = (e) => {
    e.preventDefault();
    const trimmed = scenarioName.trim();
    if (!trimmed) return;
    setSavedScenarios((prev) => [
      {
        id: String(Date.now()),
        name: trimmed,
        monthlyInterest: calc.monthlyInterest,
        state: { ...state },
      },
      ...prev,
    ]);
    setScenarioName('');
    setSaveModalOpen(false);
    notify(`Saved "${trimmed}"`);
  };

  const cardCls = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';
  const subtleBtnCls = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50';
  const inputSurfaceCls = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  return (
    <div
      className={`min-h-screen overflow-x-hidden transition-colors ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {toast && (
        <div className="fixed right-4 bottom-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}

      {/* Save Modal */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl ${cardCls}`}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Save Calculation Scenario</h3>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveScenario} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Scenario Name</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                  placeholder="e.g., Supplier Capital Loan, Fixed Deposit Q1"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-base outline-none focus:ring-2 focus:ring-indigo-500 ${inputSurfaceCls}`}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSaveModalOpen(false)}
                  className={`min-h-11 rounded-xl border px-4 text-sm font-medium ${subtleBtnCls}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Header */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark
            ? 'bg-slate-900/85 border-slate-800'
            : 'bg-white/85 border-slate-200'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Calculator className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-none sm:text-lg">
                CapitalCalc
              </h1>
              <p className="mt-0.5 hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                Personal Business Interest Tracker · BS/AD
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() =>
                setState((s) => ({
                  ...s,
                  calendarMode: s.calendarMode === 'BS' ? 'AD' : 'BS',
                }))
              }
              className={`flex min-h-10 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium sm:px-3 sm:text-sm ${subtleBtnCls}`}
            >
              <Calendar className="h-4 w-4 text-indigo-500" />
              <span>{state.calendarMode}</span>
            </button>

            {state.calendarMode === 'BS' && (
              <button
                type="button"
                onClick={() =>
                  setState((s) => ({ ...s, bsLang: s.bsLang === 'en' ? 'ne' : 'en' }))
                }
                className={`flex min-h-10 items-center rounded-xl border px-2.5 text-xs font-medium ${subtleBtnCls}`}
              >
                {state.bsLang === 'en' ? 'नेपाली' : 'EN'}
              </button>
            )}

            <button
              type="button"
              onClick={copySummary}
              className={`flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium sm:px-3 sm:text-sm ${subtleBtnCls}`}
            >
              <Copy className="h-4 w-4" />
              <span className="hidden sm:inline">Copy Summary</span>
            </button>

            <button
              type="button"
              onClick={() => setSaveModalOpen(true)}
              className="flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700 sm:text-sm"
            >
              <BookmarkPlus className="h-4 w-4" />
              <span className="hidden sm:inline">Save</span>
            </button>

            <button
              type="button"
              aria-label="Toggle theme"
              onClick={() => setIsDark((d) => !d)}
              className={`flex min-h-10 min-w-10 items-center justify-center rounded-xl border ${subtleBtnCls}`}
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left: Investment Parameters */}
          <section className={`space-y-5 rounded-2xl border p-5 sm:p-6 lg:col-span-5 ${cardCls}`}>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <SlidersHorizontal className="h-4 w-4 text-indigo-500" />
                Investment Parameters
              </h2>
              <button
                type="button"
                onClick={() => {
                  setState(DEFAULT_STATE);
                  setStartDate(todayIso());
                  notify('Calculator reset to defaults');
                }}
                className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-500 dark:text-slate-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            {/* Principal */}
            <div className="space-y-2">
              <label className="block text-sm font-medium">Invested Amount (Principal)</label>
              <div className={`flex overflow-hidden rounded-xl border focus-within:ring-2 focus-within:ring-indigo-500 ${inputSurfaceCls}`}>
                <select
                  value={state.currency}
                  onChange={(e) => {
                    const code = e.target.value;
                    const meta = CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
                    setState((s) => ({ ...s, currency: code, currencySymbol: meta.symbol }));
                  }}
                  className="border-r border-slate-200 bg-slate-100 px-3 py-3 text-sm font-semibold outline-none dark:border-slate-700 dark:bg-slate-700/70"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="1000"
                  value={state.principal}
                  onChange={(e) => setState((s) => ({ ...s, principal: e.target.value }))}
                  className="w-full bg-transparent px-3.5 py-3 text-base font-semibold tabular-nums outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {PRINCIPAL_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setState((s) => ({ ...s, principal: p.value }))}
                    className={`min-h-9 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      Number(state.principal) === p.value
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Annual Rate + Slider */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Annual Interest Rate (%)</label>
                <div className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 ${inputSurfaceCls}`}>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="0.1"
                    value={state.rate}
                    onChange={(e) => setState((s) => ({ ...s, rate: e.target.value }))}
                    className="w-16 bg-transparent text-right text-sm font-semibold tabular-nums outline-none"
                  />
                  <span className="text-xs font-semibold text-slate-400">%</span>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="40"
                step="0.25"
                value={Math.min(40, Math.max(0, Number(state.rate) || 0))}
                onChange={(e) => setState((s) => ({ ...s, rate: e.target.value }))}
                className="h-2 w-full cursor-pointer accent-indigo-600"
              />
              <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                <span>0%</span>
                <span>10%</span>
                <span>20%</span>
                <span>30%</span>
                <span>40%</span>
              </div>
            </div>

            {/* Simple / Compound */}
            <div className="space-y-2">
              <label className="block text-sm font-medium">Interest Type</label>
              <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {['simple', 'compound'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setState((s) => ({ ...s, interestType: type }))}
                    className={`min-h-10 rounded-lg py-2 text-sm font-semibold transition ${
                      state.interestType === type
                        ? 'bg-white text-indigo-600 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {type === 'simple' ? 'Simple Interest' : 'Compound Interest'}
                  </button>
                ))}
              </div>
            </div>

            {state.interestType === 'compound' && (
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Compounding Frequency</label>
                <select
                  value={state.compoundFreq}
                  onChange={(e) =>
                    setState((s) => ({ ...s, compoundFreq: Number(e.target.value) }))
                  }
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-medium outline-none ${inputSurfaceCls}`}
                >
                  <option value={365}>Daily</option>
                  <option value={12}>Monthly</option>
                  <option value={4}>Quarterly</option>
                  <option value={1}>Annually</option>
                </select>
              </div>
            )}

            {/* Duration & Nepali BS Date Range */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Duration (Exact Days / Period)</label>
                <button
                  type="button"
                  onClick={() => setShowDateRange((v) => !v)}
                  className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <CalendarRange className="h-3.5 w-3.5" />
                  {showDateRange ? 'Hide date range' : 'Use date range'}
                </button>
              </div>

              <div className={`flex overflow-hidden rounded-xl border ${inputSurfaceCls}`}>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="36500"
                  value={state.duration}
                  onChange={(e) => setState((s) => ({ ...s, duration: e.target.value }))}
                  className="w-full bg-transparent px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none"
                />
                <select
                  value={state.durationUnit}
                  onChange={(e) => setState((s) => ({ ...s, durationUnit: e.target.value }))}
                  className="border-l border-slate-200 bg-slate-100 px-3 py-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-700/70"
                >
                  <option value="days">Days</option>
                  <option value="months">Months</option>
                  <option value="years">Years</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DAY_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      setState((s) => ({
                        ...s,
                        duration: d,
                        durationUnit: 'days',
                        scheduleView: d <= 60 ? 'daily' : 'monthly',
                      }))
                    }
                    className={`min-h-9 rounded-lg px-2.5 py-1 text-xs font-medium tabular-nums ${
                      state.durationUnit === 'days' && Number(state.duration) === d
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>

              {showDateRange && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-slate-800/60">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Start Date ({state.calendarMode})
                    </label>
                    {state.calendarMode === 'BS' ? (
                      <BsPickerRow
                        isoValue={startDate}
                        onChangeIso={setStartDate}
                        lang={state.bsLang}
                        isDark={isDark}
                      />
                    ) : (
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => e.target.value && setStartDate(e.target.value)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-xs font-medium ${inputSurfaceCls}`}
                      />
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      End Date ({state.calendarMode})
                    </label>
                    {state.calendarMode === 'BS' ? (
                      <BsPickerRow
                        isoValue={endDate}
                        onChangeIso={(nextEnd) => {
                          const diff = diffDaysIso(startDate, nextEnd);
                          setState((s) => ({ ...s, duration: diff, durationUnit: 'days' }));
                        }}
                        lang={state.bsLang}
                        isDark={isDark}
                      />
                    ) : (
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          const diff = diffDaysIso(startDate, e.target.value);
                          setState((s) => ({ ...s, duration: diff, durationUnit: 'days' }));
                        }}
                        className={`w-full rounded-lg border px-2.5 py-2 text-xs font-medium ${inputSurfaceCls}`}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Day-Count Basis */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium">Day-Count Basis</label>
              <select
                value={state.dayBasis}
                onChange={(e) => setState((s) => ({ ...s, dayBasis: Number(e.target.value) }))}
                className={`w-full rounded-xl border px-3 py-2.5 text-sm font-medium outline-none ${inputSurfaceCls}`}
              >
                <option value={365}>365 Days (Standard Calendar Year)</option>
                <option value={360}>360 Days (Commercial / Bank Year)</option>
              </select>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {calc.basis === 360
                  ? 'Commercial divides the annual rate by 360 days.'
                  : 'Standard divides the annual rate by 365 days.'}
              </p>
            </div>
          </section>

          {/* Right: KPIs + Chart */}
          <section className="space-y-6 lg:col-span-7">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className={`rounded-2xl border p-5 ${cardCls}`}>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Daily Interest
                  </span>
                  <Sun className="h-4 w-4 text-emerald-500" />
                </div>
                <div className="text-2xl font-bold tabular-nums sm:text-3xl">
                  {formatMoney(calc.dailyInterest)}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {calc.basis}-day basis
                </p>
              </div>

              <div className={`rounded-2xl border p-5 ${cardCls}`}>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Monthly Interest
                  </span>
                  <Calendar className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="text-2xl font-bold tabular-nums sm:text-3xl">
                  {formatMoney(calc.monthlyInterest)}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Annual ÷ 12
                </p>
              </div>

              <div className={`rounded-2xl border p-5 ${cardCls}`}>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Interest ({calc.totalDays} Days)
                  </span>
                  <TrendingUp className="h-4 w-4 text-amber-500" />
                </div>
                <div className="text-2xl font-bold tabular-nums sm:text-3xl">
                  {formatMoney(calc.totalInterest)}
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Yearly: {formatMoney(calc.yearlyInterest)} ({(calc.effectiveAnnualRate * 100).toFixed(2)}% eff.)
                </p>
              </div>

              <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 p-5 text-white shadow-md">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
                    Total Maturity Value
                  </span>
                  <Wallet className="h-4 w-4 text-white" />
                </div>
                <div className="text-2xl font-bold tabular-nums sm:text-3xl">
                  {formatMoney(calc.totalValue)}
                </div>
                <p className="mt-1.5 text-xs text-indigo-100">
                  Principal + Interest earned
                </p>
              </div>
            </div>

            <div className={`rounded-2xl border p-5 sm:p-6 ${cardCls}`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Growth Projection</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Principal vs. Cumulative Interest
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> Principal
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Interest
                  </span>
                </div>
              </div>
              <div className="relative h-64 w-full sm:h-72">
                <canvas ref={chartCanvasRef} />
              </div>
            </div>
          </section>
        </div>

        {/* Bottom: Schedule + Saved Scenarios */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <section className={`overflow-hidden rounded-2xl border lg:col-span-8 ${cardCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold">Breakdown Schedule</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeSchedule.length} rows
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {['daily', 'monthly', 'yearly'].map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => setState((s) => ({ ...s, scheduleView: view }))}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition ${
                      state.scheduleView === view
                        ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-96 overflow-x-auto overflow-y-auto">
              <table className="w-full border-collapse text-left text-sm tabular-nums">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/95 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Period</th>
                    <th className="px-4 py-3 text-right font-semibold">Principal</th>
                    <th className="px-4 py-3 text-right font-semibold">Interest</th>
                    <th className="px-4 py-3 text-right font-semibold">Cumulative</th>
                    <th className="px-4 py-3 text-right font-semibold">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeSchedule.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{row.label}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                        {formatMoney(row.principal)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-emerald-600 dark:text-emerald-400">
                        +{formatMoney(row.periodInterest)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {formatMoney(row.cumulativeInterest)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                        {formatMoney(row.endBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={`overflow-hidden rounded-2xl border lg:col-span-4 ${cardCls}`}>
            <div className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold">Saved Scenarios</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Stored locally on your device
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold dark:bg-slate-800">
                {savedScenarios.length}
              </span>
            </div>

            <div className="max-h-96 space-y-2.5 overflow-y-auto p-4">
              {savedScenarios.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
                    <Bookmark className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-medium">No saved entries yet</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Click &ldquo;Save&rdquo; above to keep track of loans or investments.
                  </p>
                </div>
              ) : (
                savedScenarios.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-semibold">{item.name}</h4>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {formatMoney(item.state.principal, item.state.currencySymbol)} · {item.state.rate}% / yr
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                          Monthly: {formatMoney(item.monthlyInterest, item.state.currencySymbol)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setState({ ...DEFAULT_STATE, ...item.state });
                            notify(`Loaded "${item.name}"`);
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-500/20"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSavedScenarios((prev) => prev.filter((s) => s.id !== item.id));
                            notify('Scenario deleted');
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}