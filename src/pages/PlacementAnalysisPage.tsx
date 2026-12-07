import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Scale,
  Sigma,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import { exportCsvRows } from '../lib/exportDocs';
import type { OpportunityScoreResult, PdfExternalLink } from '../types/campus';

interface AnalyticsResponse {
  filterOptions: {
    colleges: Array<{ id: string; name: string; shortName: string }>;
    states: string[];
    cities: string[];
    types: string[];
    branches: string[];
    years: string[];
  };
  colleges: Array<{
    id: string;
    name: string;
    shortName: string;
    city: string;
    state: string;
    type: string;
    placementRatePct: number | null;
    avgPackageLpa: number | null;
    medianPackageLpa: number | null;
    highestPackageLpa: number | null;
  }>;
  branchPlacements: Array<{
    id: string;
    collegeId: string;
    collegeShortName: string;
    branchCode: string;
    branchName: string;
    academicYear: string;
    placementRatePct: number | null;
    avgPackageLpa: number | null;
  }>;
  history: Array<{
    id: string;
    collegeId: string;
    collegeShortName: string;
    academicYear: string;
    branchCode: string;
    placementRatePct: number | null;
    avgPackageLpa: number | null;
    highestPackageLpa: number | null;
  }>;
  recommendations: OpportunityScoreResult[];
  verifiedPdfLinks?: PdfExternalLink[];
}

interface InsightsResponse {
  strongerCollegeComparison: string;
  copingUpAnalysis: string;
  branchRecommendationsSummary: string;
  dataCaveats: string[];
  citations: Array<{
    documentName: string;
    collegeName: string;
    pageNumber: number;
    sectionTitle: string;
    academicYear: string;
  }>;
  verifiedPdfLinks?: PdfExternalLink[];
  modelUsed: string;
  warnings: string[];
}

function calcMean(vals: number[]): number | null {
  if (vals.length === 0) return null;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
}

function calcSampleStdDev(vals: number[]): number | null {
  if (vals.length < 2) return null;
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((sum, x) => sum + Math.pow(x - mean, 2), 0) / (vals.length - 1);
  return Number(Math.sqrt(variance).toFixed(2));
}

function calcMedian(vals: number[]): number | null {
  if (vals.length === 0) return null;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? Number(sorted[mid].toFixed(2))
    : Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2));
}

export function PlacementAnalysisPage() {
  const { openOutreachForCollege, openCollegeProfile } = useWorkspace();

  const [collegeId, setCollegeId] = useState('vnrvjiet-hyderabad');
  const [compareCollegeId, setCompareCollegeId] = useState('cbit-hyderabad');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [academicYear, setAcademicYear] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [generatingInsights, setGeneratingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingData(true);
    const params = new URLSearchParams({
      collegeId,
      compareCollegeId,
      state: stateFilter,
      city: cityFilter,
      academicYear,
      branch: branchFilter,
      type: typeFilter,
    });
    fetch(`/api/placements/analytics?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setAnalytics(d))
      .catch((err) => console.error(err))
      .finally(() => setLoadingData(false));
  }, [collegeId, compareCollegeId, stateFilter, cityFilter, academicYear, branchFilter, typeFilter]);

  const handleGenerateInsights = async () => {
    setGeneratingInsights(true);
    setInsightsError(null);
    try {
      const res = await fetch('/api/placements/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeId,
          compareCollegeId,
          state: stateFilter,
          city: cityFilter,
          academicYear,
          branch: branchFilter,
          type: typeFilter,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate AI insights');
      setInsights(data);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Insight generation failed');
    } finally {
      setGeneratingInsights(false);
    }
  };

  const handleExportCsv = () => {
    if (!analytics) return;
    exportCsvRows(
      `campusintel_placement_analysis_${new Date().toISOString().slice(0, 10)}.csv`,
      ['College', 'Branch', 'Academic Year', 'Placement %', 'Placement Gap %', 'Avg CTC (LPA)'],
      analytics.branchPlacements.map((b) => [
        b.collegeShortName,
        b.branchCode,
        b.academicYear,
        b.placementRatePct,
        b.placementRatePct !== null ? Number((100 - b.placementRatePct).toFixed(2)) : null,
        b.avgPackageLpa,
      ]),
    );
  };

  // Mathematical & statistical computations over filtered datasets
  const mathStats = useMemo(() => {
    const bpRates = (analytics?.branchPlacements || [])
      .map((b) => b.placementRatePct)
      .filter((x): x is number => x !== null);
    const bpPkgs = (analytics?.branchPlacements || [])
      .map((b) => b.avgPackageLpa)
      .filter((x): x is number => x !== null);
    const colRates = (analytics?.colleges || [])
      .map((c) => c.placementRatePct)
      .filter((x): x is number => x !== null);

    const meanRate = calcMean(bpRates.length ? bpRates : colRates);
    const medianRate = calcMedian(bpRates.length ? bpRates : colRates);
    const stdRate = calcSampleStdDev(bpRates.length ? bpRates : colRates);
    const meanPkg = calcMean(bpPkgs);
    const avgGapPct = meanRate !== null ? Number((100 - meanRate).toFixed(2)) : null;

    const primaryCol = analytics?.colleges.find((c) => c.id === collegeId);
    const compCol = analytics?.colleges.find((c) => c.id === compareCollegeId);
    const deltaPlacement =
      primaryCol?.placementRatePct !== null &&
      primaryCol?.placementRatePct !== undefined &&
      compCol?.placementRatePct !== null &&
      compCol?.placementRatePct !== undefined
        ? Number((primaryCol.placementRatePct - compCol.placementRatePct).toFixed(2))
        : null;

    const skewRatio =
      primaryCol?.avgPackageLpa && primaryCol?.medianPackageLpa
        ? Number((primaryCol.avgPackageLpa / primaryCol.medianPackageLpa).toFixed(2))
        : null;

    return {
      meanRate,
      medianRate,
      stdRate,
      meanPkg,
      avgGapPct,
      deltaPlacement,
      skewRatio,
      primaryShort: primaryCol?.shortName || null,
      compareShort: compCol?.shortName || null,
    };
  }, [analytics, collegeId, compareCollegeId]);

  const branchChartRows = useMemo(
    () =>
      (analytics?.branchPlacements || []).slice(0, 14).map((b) => {
        const rate = b.placementRatePct ?? 0;
        const gap = b.placementRatePct !== null ? Number((100 - b.placementRatePct).toFixed(2)) : 0;
        return {
          label: `${b.collegeShortName} · ${b.branchCode}`,
          placementPct: rate,
          gapPct: gap,
          avgLpa: b.avgPackageLpa ?? 0,
        };
      }),
    [analytics],
  );

  const packageSpreadRows = useMemo(
    () =>
      (analytics?.colleges || [])
        .filter((c) => c.avgPackageLpa !== null || c.medianPackageLpa !== null || c.highestPackageLpa !== null)
        .slice(0, 12)
        .map((c) => {
          const med = c.medianPackageLpa ?? c.avgPackageLpa ?? 0;
          const avg = c.avgPackageLpa ?? 0;
          const high = c.highestPackageLpa ?? avg;
          return {
            label: c.shortName,
            medianLpa: c.medianPackageLpa ?? 0,
            avgLpa: avg,
            highestLpa: high,
            spreadLpa: Number(Math.max(0, high - med).toFixed(2)),
          };
        }),
    [analytics],
  );

  const trendChartRows = (analytics?.history || []).map((h) => ({
    label: `${h.academicYear} (${h.collegeShortName})`,
    placementPct: h.placementRatePct ?? 0,
    avgLpa: h.avgPackageLpa ?? 0,
  }));

  const verifiedLinks = useMemo(() => {
    const raw = analytics?.verifiedPdfLinks || [];
    if (branchFilter === 'ALL' && academicYear === 'ALL') return raw;
    return raw.filter((lk) => {
      const branchOk = branchFilter === 'ALL' || lk.branchCode === 'ALL' || lk.branchCode === branchFilter;
      const yearOk = academicYear === 'ALL' || lk.academicYear === 'ALL' || lk.academicYear.includes(academicYear.slice(0, 4));
      return branchOk && yearOk;
    });
  }, [analytics, branchFilter, academicYear]);

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Placement Analysis &amp; Statistical Diagnostics
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Compare branch placement gaps, variance metrics, package skew distributions, and official institutional placement records.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={handleGenerateInsights}
            disabled={generatingInsights}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
          >
            {generatingInsights ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Generate AI Insights
          </button>
        </div>
      </div>

      {/* Multi-Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Primary College</label>
          <select
            value={collegeId}
            onChange={(e) => setCollegeId(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="ALL">All Colleges</option>
            {analytics?.filterOptions.colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Compare With</label>
          <select
            value={compareCollegeId}
            onChange={(e) => setCompareCollegeId(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="ALL">None</option>
            {analytics?.filterOptions.colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">State</label>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="ALL">All States</option>
            {analytics?.filterOptions.states.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">City</label>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="ALL">All Cities</option>
            {analytics?.filterOptions.cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Academic Year</label>
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="ALL">All Years</option>
            {analytics?.filterOptions.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Branch</label>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="ALL">All Branches</option>
            {analytics?.filterOptions.branches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Type</label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="ALL">All Types</option>
            {analytics?.filterOptions.types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mathematical & Statistical Formulas Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Sample Mean (μ_R)</span>
            <Sigma className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {mathStats.meanRate !== null ? `${mathStats.meanRate}%` : 'Not Available'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            μ = (1/n) · Σ R_i
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Std Deviation (σ_R)</span>
            <Calculator className="w-3.5 h-3.5 text-slate-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {mathStats.stdRate !== null ? `±${mathStats.stdRate}%` : 'Not Available'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            σ = √[Σ(R_i − μ)² / (n − 1)]
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Placement Gap (Δ_R)</span>
            <Calculator className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-rose-700 tabular-nums">
            {mathStats.avgGapPct !== null ? `${mathStats.avgGapPct}%` : 'Not Available'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            Δ_R = 100% − μ_R (Unplaced Deficit)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Median vs Mean Rate</span>
            <Scale className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {mathStats.medianRate !== null ? `${mathStats.medianRate}%` : 'Not Available'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            {mathStats.skewRatio !== null ? `CTC Skew μ/Med = ${mathStats.skewRatio}x` : 'Q₂ = 50th Percentile'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
            <span>Comparative Delta (ΔP)</span>
            <Scale className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
            {mathStats.deltaPlacement !== null
              ? `${mathStats.deltaPlacement > 0 ? '+' : ''}${mathStats.deltaPlacement}%`
              : 'Select 2 Colleges'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono truncate">
            {mathStats.primaryShort && mathStats.compareShort
              ? `ΔP = ${mathStats.primaryShort} − ${mathStats.compareShort}`
              : 'ΔP = R_A − R_B'}
          </div>
        </div>
      </div>

      {/* AI Insights Output Block */}
      {insightsError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {insightsError}
        </div>
      )}

      {insights && (
        <div className="bg-white border border-rose-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-rose-600" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Comparative Institutional &amp; Coping-Up Intelligence
              </h2>
            </div>
            <span className="px-2.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-mono">
              {insights.citations.length} verified PDF citations
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-600">
                Which College Is Stronger (Comparison)
              </div>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {insights.strongerCollegeComparison}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Student Coping-Up &amp; Support Benefit
              </div>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {insights.copingUpAnalysis}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Branch-Specific Training Recommendations
              </div>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {insights.branchRecommendationsSummary}
              </p>
            </div>
          </div>

          {insights.dataCaveats.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <AlertTriangle className="w-3.5 h-3.5" />
                Data Caveats &amp; Missing Metric Transparency
              </div>
              <ul className="list-disc list-inside text-xs text-amber-900 space-y-0.5">
                {insights.dataCaveats.map((cov, idx) => (
                  <li key={idx}>{cov}</li>
                ))}
              </ul>
            </div>
          )}

          {insights.citations.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Verified 2021–2025 PDF Source Citations
              </div>
              <div className="flex flex-wrap gap-2">
                {insights.citations.map((c, idx) => (
                  <a
                    key={idx}
                    href={`/assets/aistudio/${encodeURIComponent(c.documentName)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-[11px] text-slate-700 hover:text-rose-700 font-mono"
                  >
                    <FileText className="w-3 h-3 text-rose-600" />
                    {c.documentName} · p.{c.pageNumber} ({c.academicYear})
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Statistical & Mathematical Charts */}
      {loadingData ? (
        <div className="py-12 flex items-center justify-center text-sm text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
          Computing statistical models...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Chart 1: Stacked Placement Rate vs Unplaced Gap (100% Partition) + Mean Line */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Branch Placement vs. Unplaced Gap Partition (R + Δ_R = 100%)
              </h3>
              {mathStats.meanRate !== null && (
                <span className="text-[11px] font-mono text-slate-500">
                  μ = {mathStats.meanRate}%
                </span>
              )}
            </div>
            {branchChartRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                No branch placement records match the current filter combination.
              </p>
            ) : (
              <div className="h-76">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={branchChartRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={58} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                    <Tooltip
                      formatter={(val, name) => {
                        const label = String(name ?? '');
                        return label.includes('%') || label.includes('Gap')
                          ? [`${val ?? 0}%`, label]
                          : [`${val ?? 0} LPA`, label];
                      }}
                    />
                    <Legend />
                    <Bar dataKey="placementPct" stackId="ratio" name="Placed Rate (R %)" fill="#0F172A" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="gapPct" stackId="ratio" name="Unplaced Gap (Δ_R %)" fill="#FDA4AF" radius={[4, 4, 0, 0]} />
                    {mathStats.meanRate !== null && (
                      <ReferenceLine
                        y={mathStats.meanRate}
                        stroke="#E11D48"
                        strokeDasharray="4 4"
                        label={{ value: `μ=${mathStats.meanRate}%`, position: 'insideTopRight', fill: '#E11D48', fontSize: 10 }}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Chart 2: Package Dispersion & Skew Comparison (Median vs Mean vs Highest Spread) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              CTC Dispersion &amp; Mean-Median Skew (LPA)
            </h3>
            {packageSpreadRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                CTC dispersion metrics Not Available in Source for the current filters.
              </p>
            ) : (
              <div className="h-76">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={packageSpreadRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={58} />
                    <YAxis tick={{ fontSize: 11 }} unit="L" />
                    <Tooltip formatter={(val, name) => [`${val ?? 0} LPA`, String(name ?? '')]} />
                    <Legend />
                    <Bar dataKey="medianLpa" name="Median CTC (LPA)" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avgLpa" name="Mean CTC (LPA)" fill="#E11D48" radius={[4, 4, 0, 0]} />
                    <Line type="monotone" dataKey="highestLpa" name="Peak CTC (LPA)" stroke="#0F172A" strokeWidth={2} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Chart 3: Longitudinal Multi-Year Trajectory */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Multi-Year Placement Trajectory &amp; Average CTC Progression
            </h3>
            {trendChartRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                No longitudinal cycle history matched these filters.
              </p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendChartRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} unit="L" />
                    <Tooltip />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="placementPct" name="Placement %" stroke="#E11D48" strokeWidth={2.5} />
                    <Line yAxisId="right" type="monotone" dataKey="avgLpa" name="Avg CTC (LPA)" stroke="#0F172A" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Verified Placement Record Links */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-rose-600" />
              Verified Placement Record Links
            </h3>
            <p className="text-xs text-slate-500">
              Official institutional placement portals, reports, and campus records extracted directly from 2021–2025 PDFs for active filters.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">{verifiedLinks.length} verified link(s)</span>
        </div>

        {verifiedLinks.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No external link in PDF for the current college/branch/year filter selection.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {verifiedLinks.map((lk) => (
              <a
                key={lk.id}
                href={lk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-rose-300 hover:bg-rose-50/30 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold uppercase text-slate-700">
                      {lk.collegeShortName || lk.collegeId}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">{lk.academicYear}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 truncate mt-1">{lk.label}</div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">{lk.url}</div>
                </div>
                <ExternalLink className="w-4 h-4 text-rose-600 shrink-0" />
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Surfaced Branch-Specific Recommendations */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Branch-Specific Training Recommendations
            </h3>
            <p className="text-xs text-slate-500">
              Mapped directly to each institution&apos;s branch placement deficits and verified departmental needs.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(analytics?.recommendations || []).map((rec) => (
            <div key={rec.collegeId} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => openCollegeProfile(rec.collegeId, 'score')}
                  className="font-display text-sm font-bold text-slate-900 hover:text-rose-600"
                >
                  {rec.collegeName}
                </button>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono text-xs font-bold">
                  Score {rec.totalScore}
                </span>
              </div>
              <div className="text-xs font-semibold text-rose-700">
                Primary Track: {rec.primaryRecommendation.programName} ({rec.primaryRecommendation.trackCategory})
              </div>
              <div className="space-y-1.5">
                {rec.branchRecommendations.slice(0, 3).map((br) => (
                  <div key={br.branchCode} className="flex items-center justify-between gap-2 text-xs bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-slate-900 mr-2">{br.branchCode}</span>
                      <span className="text-slate-700">{br.recommendedProgramName}</span>
                    </div>
                    <button
                      onClick={() => openOutreachForCollege(rec.collegeId, br.branchCode)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 shrink-0 hover:underline"
                    >
                      Pitch <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
