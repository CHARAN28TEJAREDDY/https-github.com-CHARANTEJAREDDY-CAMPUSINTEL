import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Filter,
  Globe,
  Layers,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { College, CollegeType, ResearchRun } from '../types/campus';

const COLLEGE_TYPES: CollegeType[] = [
  'Private Autonomous',
  'Deemed',
  'IIT',
  'NIT',
  'IIIT',
  'State Govt',
];

function provenanceLabel(sourceType: College['sourceType']) {
  if (sourceType === 'pdf_report') return 'Verified PDF';
  if (sourceType === 'web_grounded' || sourceType === 'tavily_web' || sourceType === 'gemini_grounded') {
    return 'Live Grounded';
  }
  return 'Manual Entry';
}

export function DiscoverPage() {
  const {
    colleges,
    scores,
    discoverySeed,
    setDiscoverySeed,
    openCollegeProfile,
    openOutreachForCollege,
    refreshWorkspace,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [setView, setSetView] = useState<'both' | 'set1' | 'set2'>('both');

  const [liveQuery, setLiveQuery] = useState('');
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveResult, setLiveResult] = useState<{
    run: ResearchRun;
    discoveredColleges: College[];
    warnings: string[];
  } | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  // Add / Edit Institution Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCollege, setEditingCollege] = useState<College | null>(null);
  const [formName, setFormName] = useState('');
  const [formShortName, setFormShortName] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formState, setFormState] = useState('');
  const [formType, setFormType] = useState<CollegeType>('Private Autonomous');
  const [formAffiliation, setFormAffiliation] = useState('');
  const [formNaac, setFormNaac] = useState('');
  const [formNirf, setFormNirf] = useState('');
  const [formWebsite, setFormWebsite] = useState('');
  const [formIntake, setFormIntake] = useState('');
  const [formPlacementRate, setFormPlacementRate] = useState('');
  const [formAvgLpa, setFormAvgLpa] = useState('');
  const [formMedianLpa, setFormMedianLpa] = useState('');
  const [formHighestLpa, setFormHighestLpa] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formDatasetSet, setFormDatasetSet] = useState<1 | 2>(2);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (discoverySeed) {
      if (discoverySeed.query) setQuery(discoverySeed.query);
      if (discoverySeed.state) setStateFilter(discoverySeed.state);
      if (discoverySeed.type) setTypeFilter(discoverySeed.type);
      if (discoverySeed.branch) setBranchFilter(discoverySeed.branch);
      setDiscoverySeed(null);
    }
  }, [discoverySeed, setDiscoverySeed]);

  const states = useMemo(() => Array.from(new Set(colleges.map((c) => c.state))).sort(), [colleges]);
  const types = useMemo(() => Array.from(new Set(colleges.map((c) => c.type))).sort(), [colleges]);

  const scoreMap = useMemo(() => {
    const m: Record<string, { score: number; track: string; branches: string[] }> = {};
    for (const s of scores) {
      m[s.collegeId] = {
        score: s.totalScore,
        track: s.primaryRecommendation.programName,
        branches: s.offeredBranches,
      };
    }
    return m;
  }, [scores]);

  const set1Count = useMemo(
    () => colleges.filter((c) => (c.datasetSet ?? 1) === 1).length,
    [colleges],
  );
  const set2Count = useMemo(
    () => colleges.filter((c) => c.datasetSet === 2).length,
    [colleges],
  );

  const filteredColleges = useMemo(() => {
    const q = query.trim().toLowerCase();
    return colleges.filter((c) => {
      const ds = c.datasetSet ?? 1;
      if (setView === 'set1' && ds !== 1) return false;
      if (setView === 'set2' && ds !== 2) return false;
      if (q) {
        const offered = (scoreMap[c.id]?.branches || []).join(' ');
        const hay = `${c.name} ${c.shortName} ${c.city} ${c.state} ${c.type} ${offered} ${c.summary || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (stateFilter !== 'ALL' && c.state !== stateFilter) return false;
      if (typeFilter !== 'ALL' && c.type !== typeFilter) return false;
      if (branchFilter !== 'ALL') {
        const offered = scoreMap[c.id]?.branches || [];
        if (!offered.includes(branchFilter)) return false;
      }
      return true;
    });
  }, [colleges, setView, query, stateFilter, typeFilter, branchFilter, scoreMap]);

  const groupedSets = useMemo(() => {
    const s1 = filteredColleges.filter((c) => (c.datasetSet ?? 1) === 1);
    const s2 = filteredColleges.filter((c) => c.datasetSet === 2);
    return { s1, s2 };
  }, [filteredColleges]);

  const hasActiveFilter = Boolean(
    query.trim() || stateFilter !== 'ALL' || typeFilter !== 'ALL' || branchFilter !== 'ALL',
  );

  const handleResetFilters = () => {
    setQuery('');
    setStateFilter('ALL');
    setTypeFilter('ALL');
    setBranchFilter('ALL');
    setSetView('both');
  };

  const handleAutonomousResearch = async () => {
    const q = (liveQuery || query).trim();
    if (!q) {
      setLiveError('Enter an institution, city, branch (e.g., Ashoka ECE), or placement keyword to launch live research.');
      return;
    }
    setLiveLoading(true);
    setLiveError(null);
    try {
      const res = await fetch('/api/research/autonomous', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Live research request failed');
      }
      setLiveResult(data);
      await refreshWorkspace();
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Research request failed');
    } finally {
      setLiveLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingCollege(null);
    setFormName('');
    setFormShortName('');
    setFormCity('');
    setFormState('');
    setFormType('Private Autonomous');
    setFormAffiliation('');
    setFormNaac('');
    setFormNirf('');
    setFormWebsite('');
    setFormIntake('');
    setFormPlacementRate('');
    setFormAvgLpa('');
    setFormMedianLpa('');
    setFormHighestLpa('');
    setFormSummary('');
    setFormDatasetSet(2);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (c: College) => {
    setEditingCollege(c);
    setFormName(c.name);
    setFormShortName(c.shortName);
    setFormCity(c.city);
    setFormState(c.state);
    setFormType(c.type);
    setFormAffiliation(c.affiliation || '');
    setFormNaac(c.naacGrade || '');
    setFormNirf(c.nirfRank || '');
    setFormWebsite(c.website || '');
    setFormIntake(c.totalIntake !== null ? String(c.totalIntake) : '');
    setFormPlacementRate(c.placementRatePct !== null ? String(c.placementRatePct) : '');
    setFormAvgLpa(c.avgPackageLpa !== null ? String(c.avgPackageLpa) : '');
    setFormMedianLpa(c.medianPackageLpa !== null ? String(c.medianPackageLpa) : '');
    setFormHighestLpa(c.highestPackageLpa !== null ? String(c.highestPackageLpa) : '');
    setFormSummary(c.summary || '');
    setFormDatasetSet(c.datasetSet === 2 ? 2 : 1);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCity.trim() || !formState.trim()) {
      setFormError('Institution Name, City, and State are required.');
      return;
    }
    setFormSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: formName.trim(),
        shortName: formShortName.trim() || formName.trim().slice(0, 32),
        city: formCity.trim(),
        state: formState.trim(),
        type: formType,
        affiliation: formAffiliation.trim() || null,
        naacGrade: formNaac.trim() || null,
        nirfRank: formNirf.trim() || null,
        website: formWebsite.trim() || null,
        totalIntake: formIntake ? Number(formIntake) : null,
        placementRatePct: formPlacementRate ? Number(formPlacementRate) : null,
        avgPackageLpa: formAvgLpa ? Number(formAvgLpa) : null,
        medianPackageLpa: formMedianLpa ? Number(formMedianLpa) : null,
        highestPackageLpa: formHighestLpa ? Number(formHighestLpa) : null,
        summary: formSummary.trim() || null,
        datasetSet: formDatasetSet,
      };
      const url = editingCollege
        ? `/api/colleges/${encodeURIComponent(editingCollege.id)}`
        : '/api/colleges';
      const res = await fetch(url, {
        method: editingCollege ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save institution');
      }
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setFormSaving(false);
    }
  };

  const renderCollegeCard = (c: College) => {
    const sc = scoreMap[c.id];
    const verifiedDate = c.verifiedAt ? c.verifiedAt.slice(0, 10) : 'Verified';
    return (
      <div
        key={c.id}
        className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-slate-300 transition-colors flex flex-col justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                {c.type}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-600 text-[10px] font-medium">
                {provenanceLabel(c.sourceType)} · {verifiedDate}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openEditModal(c)}
                title="Edit institution metadata"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-mono text-xs font-semibold tabular-nums">
                Score {sc?.score ?? 70}
              </span>
            </div>
          </div>

          <div>
            <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
              {c.name}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {c.city}, {c.state}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Placement</div>
              <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {c.placementRatePct !== null ? `${c.placementRatePct}%` : 'Not in Source'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Avg CTC</div>
              <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {c.avgPackageLpa !== null ? `${c.avgPackageLpa}L` : 'Not in Source'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Highest</div>
              <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {c.highestPackageLpa !== null ? `${c.highestPackageLpa}L` : 'Not in Source'}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-2.5">
            <span className="font-semibold text-slate-800">Recommended Track: </span>
            {sc?.track || c.trainingFocus || 'Not Available in Source'}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
          <button
            onClick={() => openCollegeProfile(c.id, 'overview')}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Building2 className="w-3.5 h-3.5" />
            360° Profile
          </button>
          <button
            onClick={() => openOutreachForCollege(c.id, sc?.branches?.[0] || 'CSE')}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Outreach
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Discover Colleges</h1>
          <p className="text-sm text-slate-500 mt-1">
            Browse verified engineering institutions across Set 1 &amp; Set 2, filter by branch or region, or run live institutional discovery.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm self-start"
        >
          <Plus className="w-4 h-4" />
          Add Institution
        </button>
      </div>

      {/* Dataset Set Switcher + Search Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Layers className="w-4 h-4 text-rose-600" />
            Institutional Cohort Views:
          </div>
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 gap-1">
            {[
              { id: 'both' as const, label: `Both Sets (${colleges.length})` },
              { id: 'set1' as const, label: `Set 1 (${set1Count} Colleges)` },
              { id: 'set2' as const, label: `Set 2 (${set2Count} Colleges)` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSetView(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  setView === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search college name, city, branch (e.g., Ashoka ECE, Kurnool, IIT)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-rose-500"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white outline-none focus:border-rose-500"
            >
              <option value="ALL">All States</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white outline-none focus:border-rose-500"
            >
              <option value="ALL">All Types</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white outline-none focus:border-rose-500"
            >
              <option value="ALL">All Branches</option>
              <option value="CSE">CSE</option>
              <option value="ECE">ECE</option>
              <option value="EEE">EEE</option>
              <option value="MECH">MECH</option>
              <option value="CIVIL">CIVIL</option>
              <option value="AI-DS">AI-DS</option>
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-rose-600 shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span>Quick regions:</span>
          {[
            { label: 'Andhra Pradesh', fn: () => setStateFilter('Andhra Pradesh') },
            { label: 'Telangana', fn: () => setStateFilter('Telangana') },
            { label: 'Tamil Nadu', fn: () => setStateFilter('Tamil Nadu') },
            { label: 'Karnataka', fn: () => setStateFilter('Karnataka') },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.fn}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Autonomous Grounded College Research Panel (Clean copy — no internal pipeline chains) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
              <Globe className="w-4 h-4 text-rose-600" />
              Live Institutional Discovery &amp; Branch Research
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Synthesizes verified 2021–2025 institutional disclosures and live public records for any campus or branch query.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 self-start">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified Source Grounding
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            value={liveQuery}
            onChange={(e) => setLiveQuery(e.target.value)}
            placeholder="e.g., Ashoka ECE OR NIT Warangal 2025 placements CSE median package"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-rose-500"
          />
          <button
            type="button"
            disabled={liveLoading}
            onClick={handleAutonomousResearch}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold shrink-0"
          >
            {liveLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-rose-400" />}
            Run Live Research
          </button>
        </div>

        {liveError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{liveError}</span>
          </div>
        )}

        {liveResult && (
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {liveResult.run.sourcesUsed.map((src) => (
                  <span
                    key={src}
                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
                  >
                    {src}
                  </span>
                ))}
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                  {liveResult.run.recordsFound} record(s) matched · {liveResult.run.collegesAdded} newly saved
                </span>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{liveResult.run.summary}</p>

            {liveResult.run.dataCaveats.length > 0 && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                <span className="font-semibold">Data Caveats: </span>
                {liveResult.run.dataCaveats.join(' · ')}
              </div>
            )}

            {liveResult.discoveredColleges.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {liveResult.discoveredColleges.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{c.name}</div>
                      <div className="text-xs text-slate-500">
                        {c.city}, {c.state} · {c.type}
                      </div>
                      <div className="text-xs font-mono text-slate-700 mt-1 tabular-nums">
                        Placement: {c.placementRatePct !== null ? `${c.placementRatePct}%` : 'Not Available in Source'} · Avg:{' '}
                        {c.avgPackageLpa !== null ? `${c.avgPackageLpa} LPA` : 'Not Available in Source'}
                      </div>
                    </div>
                    <button
                      onClick={() => openCollegeProfile(c.id, 'overview')}
                      className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold shrink-0"
                    >
                      Open 360°
                    </button>
                  </div>
                ))}
              </div>
            )}

            {liveResult.run.citations.length > 0 && (
              <div className="pt-1 flex flex-wrap gap-2">
                {liveResult.run.citations.slice(0, 5).map((cit, i) =>
                  cit.url ? (
                    <a
                      key={i}
                      href={cit.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-rose-600 bg-white border border-slate-200 px-2 py-1 rounded-md"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {cit.title.slice(0, 48)}
                    </a>
                  ) : (
                    <span
                      key={i}
                      className="text-[11px] text-slate-600 bg-white border border-slate-200 px-2 py-1 rounded-md"
                    >
                      {cit.title.slice(0, 48)}
                    </span>
                  ),
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Directory Listing */}
      {filteredColleges.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900">
            No matching institutions in current filter
          </h3>
          <p className="text-sm text-slate-500">
            Clear filters or click &ldquo;Run Live Research&rdquo; above with &ldquo;{query || stateFilter}&rdquo; to search verified sources.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
          >
            Show All {colleges.length} Institutions
          </button>
        </div>
      ) : setView === 'both' && !hasActiveFilter ? (
        <div className="space-y-8">
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Set 1 — Primary Accredited Engineering Campuses ({groupedSets.s1.length})
              </h2>
              <span className="text-xs text-slate-500">Cohort Set 1</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groupedSets.s1.map(renderCollegeCard)}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Set 2 — Autonomous &amp; National Partner Campuses ({groupedSets.s2.length})
              </h2>
              <span className="text-xs text-slate-500">Cohort Set 2</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {groupedSets.s2.map(renderCollegeCard)}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-500">
            Showing {filteredColleges.length} verified institution(s)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredColleges.map(renderCollegeCard)}
          </div>
        </div>
      )}

      {/* Add / Edit Institution Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveCollege}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingCollege ? `Edit ${editingCollege.shortName}` : 'Add Verified Institution'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Full Official Name *</label>
                <input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  placeholder="e.g., G. Pulla Reddy Engineering College"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Short Name</label>
                <input
                  value={formShortName}
                  onChange={(e) => setFormShortName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  placeholder="e.g., GPREC Kurnool"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Institution Type</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as CollegeType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {COLLEGE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">City *</label>
                <input
                  value={formCity}
                  onChange={(e) => setFormCity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State *</label>
                <input
                  value={formState}
                  onChange={(e) => setFormState(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dataset Cohort Set</label>
                <select
                  value={formDatasetSet}
                  onChange={(e) => setFormDatasetSet(Number(e.target.value) === 1 ? 1 : 2)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value={1}>Set 1</option>
                  <option value={2}>Set 2</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NAAC Grade</label>
                <input
                  value={formNaac}
                  onChange={(e) => setFormNaac(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  placeholder="e.g., A+"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIRF Rank</label>
                <input
                  value={formNirf}
                  onChange={(e) => setFormNirf(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Official Website URL</label>
                <input
                  value={formWebsite}
                  onChange={(e) => setFormWebsite(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Placement Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formPlacementRate}
                  onChange={(e) => setFormPlacementRate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  placeholder="Leave blank if unknown"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Average Package (LPA)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formAvgLpa}
                  onChange={(e) => setFormAvgLpa(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  placeholder="Leave blank if unknown"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Median Package (LPA)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formMedianLpa}
                  onChange={(e) => setFormMedianLpa(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Highest Package (LPA)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formHighestLpa}
                  onChange={(e) => setFormHighestLpa(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Annual Intake</label>
                <input
                  type="number"
                  value={formIntake}
                  onChange={(e) => setFormIntake(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">University Affiliation</label>
                <input
                  value={formAffiliation}
                  onChange={(e) => setFormAffiliation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Verified Summary</label>
                <textarea
                  rows={2}
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formSaving}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {formSaving ? 'Saving…' : editingCollege ? 'Save Changes' : 'Add Institution'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
