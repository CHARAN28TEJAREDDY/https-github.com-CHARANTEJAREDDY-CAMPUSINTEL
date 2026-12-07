import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Plus, SlidersHorizontal, Target, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { OpportunityScoreResult, TrainingProgram } from '../types/campus';

export function OpportunityScoresPage() {
  const { openCollegeProfile, openOutreachForCollege, refreshWorkspace } = useWorkspace();

  const [intakeWeight, setIntakeWeight] = useState(30);
  const [placementWeight, setPlacementWeight] = useState(40);
  const [packageWeight, setPackageWeight] = useState(30);

  const [scores, setScores] = useState<OpportunityScoreResult[]>([]);
  const [catalog, setCatalog] = useState<TrainingProgram[]>([]);
  const [selectedScore, setSelectedScore] = useState<OpportunityScoreResult | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState(false);

  const [newTrackName, setNewTrackName] = useState('');
  const [newTrackCategory, setNewTrackCategory] = useState('Software & Cloud');
  const [newTrackBranches, setNewTrackBranches] = useState('CSE, IT');
  const [newTrackWeeks, setNewTrackWeeks] = useState(10);
  const [newTrackProblem, setNewTrackProblem] = useState('');

  useEffect(() => {
    const params = new URLSearchParams({
      intakeWeight: String(intakeWeight),
      placementWeight: String(placementWeight),
      packageWeight: String(packageWeight),
    });
    fetch(`/api/scores?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setScores(d.scores || []);
        setCatalog(d.catalog || []);
        if (d.scores?.length > 0 && !selectedScore) {
          setSelectedScore(d.scores[0]);
        }
      })
      .catch((err) => console.error('Failed loading scores:', err));
  }, [intakeWeight, placementWeight, packageWeight]);

  const activeInspect = useMemo(() => {
    if (!selectedScore) return scores[0] || null;
    return scores.find((s) => s.collegeId === selectedScore.collegeId) || scores[0] || null;
  }, [scores, selectedScore]);

  const handleAddTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrackName.trim()) return;
    await fetch('/api/training-catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newTrackName.trim(),
        trackCategory: newTrackCategory,
        targetBranches: newTrackBranches.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
        durationWeeks: newTrackWeeks,
        hours: newTrackWeeks * 12,
        problemSolved: newTrackProblem.trim() || 'Targeted campus placement & employability gap track',
      }),
    });
    setNewTrackName('');
    setNewTrackProblem('');
    const updated = await fetch('/api/training-catalog').then((r) => r.json());
    setCatalog(updated.catalog || []);
    await refreshWorkspace();
  };

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Branch- &amp; Placement-Gap Opportunity Scores
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Transparent scoring (Intake + Placement Gap + Package Gap with proportional renormalization for missing data) mapped to branch-specific training tracks.
          </p>
        </div>

        <button
          onClick={() => setShowCatalogModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 self-start"
        >
          <BookOpen className="w-4 h-4 text-rose-600" />
          Training Catalog ({catalog.length} Tracks)
        </button>
      </div>

      {/* Live Weight Sliders */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 font-display">
            <SlidersHorizontal className="w-4 h-4 text-rose-600" />
            Scoring Weights (Auto-normalized if a metric is Missing / Not Available)
          </div>
          <button
            onClick={() => {
              setIntakeWeight(30);
              setPlacementWeight(40);
              setPackageWeight(30);
            }}
            className="text-xs font-medium text-rose-600 hover:underline"
          >
            Reset 30 / 40 / 30
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
              <span>Student Intake Volume</span>
              <span className="font-mono font-bold tabular-nums">{intakeWeight}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={intakeWeight}
              onChange={(e) => setIntakeWeight(Number(e.target.value))}
              className="w-full accent-rose-600"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
              <span>Unplaced / Placement Gap</span>
              <span className="font-mono font-bold tabular-nums">{placementWeight}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={placementWeight}
              onChange={(e) => setPlacementWeight(Number(e.target.value))}
              className="w-full accent-rose-600"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
              <span>Package Uplift Potential</span>
              <span className="font-mono font-bold tabular-nums">{packageWeight}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={packageWeight}
              onChange={(e) => setPackageWeight(Number(e.target.value))}
              className="w-full accent-rose-600"
            />
          </div>
        </div>
      </div>

      {/* Main Split: Ranked Table + Branch-Level Recommendation Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Ranked Campus Opportunity Matrix ({scores.length})
            </h2>
            <span className="text-xs text-slate-500">Click row to inspect branch gaps</span>
          </div>
          <div className="overflow-x-auto max-h-[600px] overflow-y-auto scrollbar-thin">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Institution</th>
                  <th className="py-2.5 px-3 text-center">Score</th>
                  <th className="py-2.5 px-3 text-center">Placement</th>
                  <th className="py-2.5 px-4">Tailored Primary Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {scores.map((item) => {
                  const isSelected = activeInspect?.collegeId === item.collegeId;
                  return (
                    <tr
                      key={item.collegeId}
                      onClick={() => setSelectedScore(item)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-rose-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{item.shortName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.city}, {item.state}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 font-mono font-bold tabular-nums">
                          {item.totalScore}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-slate-700 tabular-nums">
                        {item.overallPlacementRatePct !== null ? `${item.overallPlacementRatePct}%` : 'Not Available'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{item.primaryRecommendation.programName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.primaryRecommendation.trackCategory} · {item.primaryRecommendation.targetBranches.join(', ')}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          {activeInspect ? (
            <>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                    Branch Gap &amp; Track Fit
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                    {activeInspect.collegeName}
                  </h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {activeInspect.city}, {activeInspect.state} · Completeness {activeInspect.dataCompletenessPct}%
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                    {activeInspect.totalScore}
                  </div>
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">Opp Score</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">
                    Intake ({activeInspect.scoreBreakdown.effectiveWeights.intake}%)
                  </div>
                  <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {activeInspect.scoreBreakdown.intakeScore ?? 'Not in Source'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">
                    Placement Gap ({activeInspect.scoreBreakdown.effectiveWeights.placementGap}%)
                  </div>
                  <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {activeInspect.scoreBreakdown.placementGapScore ?? 'Not in Source'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] uppercase text-slate-400 font-semibold">
                    Package Gap ({activeInspect.scoreBreakdown.effectiveWeights.packageGap}%)
                  </div>
                  <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {activeInspect.scoreBreakdown.packageGapScore ?? 'Not in Source'}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
                    <Target className="w-3.5 h-3.5" />
                    Primary Track: {activeInspect.primaryRecommendation.programName}
                  </div>
                  {(activeInspect.primaryRecommendation.durationWeeks || activeInspect.primaryRecommendation.deliveryMode) && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-800">
                      {activeInspect.primaryRecommendation.durationWeeks ?? 10}W / {activeInspect.primaryRecommendation.hours ?? 120}h · {activeInspect.primaryRecommendation.deliveryMode || 'Hybrid'}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-semibold text-slate-600">
                  Target Branches: {activeInspect.primaryRecommendation.targetBranches.join(', ')}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {activeInspect.primaryRecommendation.rationale}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold text-slate-900">
                  Branch-Level Gap Recommendations ({activeInspect.branchRecommendations.length})
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                  {activeInspect.branchRecommendations.map((br) => (
                    <div
                      key={`${br.branchCode}-${br.academicYear}`}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                            {br.branchCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              br.priority === 'Critical'
                                ? 'bg-rose-100 text-rose-700'
                                : br.priority === 'High'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {br.priority}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          {br.placementRatePct !== null ? `${br.placementRatePct}% placed` : 'Rate Not in Source'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-slate-900">
                        <span>{br.recommendedProgramName} ({br.trackCategory})</span>
                        {(br.durationWeeks || br.deliveryMode) && (
                          <span className="text-[10px] font-mono text-slate-500">
                            {br.durationWeeks ?? 10}W / {br.hours ?? 120}h · {br.deliveryMode || 'On-Campus / Live'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 leading-relaxed">{br.rationale}</div>
                      <div className="pt-1 flex justify-end">
                        <button
                          onClick={() => openOutreachForCollege(activeInspect.collegeId, br.branchCode)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          Draft {br.branchCode} Outreach
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => openCollegeProfile(activeInspect.collegeId, 'proposal')}
                  className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  Generate Tailored Proposal
                </button>
                <button
                  onClick={() =>
                    openOutreachForCollege(
                      activeInspect.collegeId,
                      activeInspect.branchRecommendations[0]?.branchCode || 'CSE',
                    )
                  }
                  className="py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  Outreach Studio
                </button>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Select an institution to view branch scores.</p>
          )}
        </div>
      </div>

      {/* Training Catalog Modal */}
      {showCatalogModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowCatalogModal(false)}
        >
          <div
            className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Registered EdTech Training Catalog
                </h3>
                <p className="text-xs text-slate-500">
                  Multi-domain tracks mapped dynamically to college branch placement deficits.
                </p>
              </div>
              <button
                onClick={() => setShowCatalogModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {catalog.map((prog) => (
                  <div key={prog.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-rose-600">{prog.code}</span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {prog.durationWeeks} Weeks · {prog.hours} Hrs
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{prog.name}</div>
                    <div className="text-[11px] font-semibold text-slate-600">
                      Branches: {prog.targetBranches.join(', ')}
                    </div>
                    <p className="text-xs text-slate-600">{prog.problemSolved}</p>
                    <div className="text-[11px] text-emerald-700 font-mono flex items-center gap-1 pt-1">
                      <CheckCircle2 className="w-3 h-3" />
                      ₹{prog.feePerStudentInr.toLocaleString('en-IN')} / student · {prog.deliveryMode}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddTrack} className="border-t border-slate-200 pt-4 space-y-3">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-rose-600" />
                  Add Custom Training Track
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    value={newTrackName}
                    onChange={(e) => setNewTrackName(e.target.value)}
                    placeholder="Track Name"
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none"
                  />
                  <input
                    value={newTrackBranches}
                    onChange={(e) => setNewTrackBranches(e.target.value)}
                    placeholder="Branches (e.g. ECE, EEE)"
                    className="px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none"
                  />
                  <input
                    type="number"
                    value={newTrackWeeks}
                    onChange={(e) => setNewTrackWeeks(Number(e.target.value))}
                    placeholder="Weeks"
                    className="px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none"
                  />
                </div>
                <div className="flex gap-2.5">
                  <input
                    value={newTrackProblem}
                    onChange={(e) => setNewTrackProblem(e.target.value)}
                    placeholder="Placement gap / skill problem solved..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                  >
                    Add Track
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
