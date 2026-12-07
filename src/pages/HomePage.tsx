import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export function HomePage() {
  const {
    colleges,
    scores,
    proposals,
    followups,
    crmPipeline,
    setActiveTab,
    openCollegeProfile,
    setDiscoverySeed,
  } = useWorkspace();

  const [timeHorizon, setTimeHorizon] = useState<'This month' | 'Last quarter' | 'All cycles'>('This month');
  const [idealState, setIdealState] = useState('ALL');
  const [idealStream, setIdealStream] = useState('ALL');

  const statesList = useMemo(
    () => Array.from(new Set(colleges.map((c) => c.state))).sort(),
    [colleges],
  );

  const kpis = useMemo(() => {
    const totalColleges = colleges.length;
    const verifiedCount = colleges.filter((c) =>
      ['pdf_report', 'web_grounded', 'tavily_web', 'gemini_grounded'].includes(c.sourceType),
    ).length;
    const verifiedPct = totalColleges > 0 ? Math.round((verifiedCount / totalColleges) * 100) : 0;
    const proposalsDrafted = proposals.length;
    const pendingFollowups = followups.filter((f) => f.status === 'Pending');
    const todayIso = new Date().toISOString().slice(0, 10);
    const dueTodayCount = pendingFollowups.filter((f) => f.dueDate <= todayIso).length;
    return {
      totalColleges,
      verifiedCount,
      verifiedPct,
      proposalsDrafted,
      pendingCount: pendingFollowups.length,
      dueTodayCount,
    };
  }, [colleges, proposals, followups]);

  const crmByCollege = useMemo(() => {
    const m: Record<string, string> = {};
    for (const row of crmPipeline) {
      m[row.collegeId] = row.stage;
    }
    return m;
  }, [crmPipeline]);

  const recommended = useMemo(() => scores.slice(0, 4), [scores]);

  const nextMoves = useMemo(
    () => followups.filter((f) => f.status === 'Pending').slice(0, 4),
    [followups],
  );

  const pipelineSummary = useMemo(() => {
    const prospecting = crmPipeline.filter((c) =>
      ['Identified', 'Follow-Up Due'].includes(c.stage),
    ).length;
    const engaged = crmPipeline.filter((c) =>
      ['Outreach Sent', 'In Conversation', 'Proposal Sent'].includes(c.stage),
    ).length;
    const partnered = crmPipeline.filter((c) => c.stage === 'Partnered').length;
    return { prospecting, engaged, partnered };
  }, [crmPipeline]);

  const uncontactedStrongCount = useMemo(() => {
    return scores.filter((s) => {
      const st = crmByCollege[s.collegeId];
      return (s.overallPlacementRatePct ?? 0) >= 65 && (!st || st === 'Identified');
    }).length;
  }, [scores, crmByCollege]);

  const handleIdealMatch = () => {
    setDiscoverySeed({
      state: idealState,
      branch: idealStream,
    });
    setActiveTab('discover');
  };

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900">
            Plan Smarter. Partner Better.
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Public-interest institutional intelligence, placement gap diagnostics, and academic partnership coordination.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-700 self-start">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={timeHorizon}
            onChange={(e) => setTimeHorizon(e.target.value as typeof timeHorizon)}
            className="bg-transparent outline-none cursor-pointer"
          >
            <option value="This month">This month</option>
            <option value="Last quarter">Last quarter</option>
            <option value="All cycles">All cycles</option>
          </select>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Colleges in Workspace</span>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2.5 tabular-nums font-display">
            {kpis.totalColleges}
          </div>
          <div className="text-xs text-emerald-600 font-medium mt-1.5">
            2021–2025 PDF & Web indexed
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Profiles Verified</span>
            <CheckCircle2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2.5 tabular-nums font-display">
            {kpis.verifiedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            <span className="text-emerald-600 font-semibold">{kpis.verifiedPct}%</span> of your workspace
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Proposals Drafted</span>
            <Mail className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2.5 tabular-nums font-display">
            {kpis.proposalsDrafted}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Ready for TPO review & export
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Follow-ups Due</span>
            <Clock className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-3xl font-bold text-slate-900 mt-2.5 tabular-nums font-display">
            {kpis.pendingCount}
          </div>
          <div className="text-xs text-rose-600 font-medium mt-1.5">
            {kpis.dueTodayCount} today need your attention
          </div>
        </div>
      </div>

      {/* Hero Discovery Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
            YOUR NEXT GREAT PARTNERSHIP STARTS HERE
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
            Find the Right Colleges.
            <br />
            Build Meaningful Partnerships.
          </h2>
          <p className="text-sm text-slate-500 max-w-xl">
            Discover, evaluate, and connect with campuses backed by 2021–2025 placement dossiers,
            branch-gap training recommendations, and live web research.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              onClick={() => setActiveTab('discover')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              Discover colleges
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveTab('scores')}
              className="text-sm font-semibold text-slate-700 hover:text-rose-600 transition-colors"
            >
              Explore opportunity scores
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="text-sm font-semibold text-slate-900">What does your ideal campus look like?</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Location</label>
              <select
                value={idealState}
                onChange={(e) => setIdealState(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 outline-none focus:border-rose-500"
              >
                <option value="ALL">All India</option>
                {statesList.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Branch Focus</label>
              <select
                value={idealStream}
                onChange={(e) => setIdealStream(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 outline-none focus:border-rose-500"
              >
                <option value="ALL">All Engineering</option>
                <option value="CSE">CSE</option>
                <option value="ECE">ECE</option>
                <option value="EEE">EEE</option>
                <option value="MECH">Mechanical</option>
                <option value="CIVIL">Civil</option>
                <option value="AI-DS">AI & Data Science</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-500">
              {colleges.length} verified college profiles
            </span>
            <button
              onClick={handleIdealMatch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              Find matches
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Grid: Recommended Table + Next Moves & Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Recommended for your workspace
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by branch-specific placement gaps, intake volume & salary uplift potential
              </p>
            </div>
            <button
              onClick={() => setActiveTab('scores')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            <div className="grid grid-cols-12 text-[11px] font-semibold uppercase tracking-wider text-slate-400 pb-2 px-2">
              <div className="col-span-5">College & Best-Fit Track</div>
              <div className="col-span-2 text-center">Opportunity</div>
              <div className="col-span-2 text-center">Placement</div>
              <div className="col-span-3 text-right">Outreach status</div>
            </div>

            {recommended.map((item) => {
              const crmStage = crmByCollege[item.collegeId] || 'Identified';
              const stageBadge =
                crmStage === 'In Conversation' || crmStage === 'Partnered'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : crmStage === 'Proposal Sent' || crmStage === 'Outreach Sent'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';

              return (
                <button
                  key={item.collegeId}
                  onClick={() => openCollegeProfile(item.collegeId, 'overview')}
                  className="w-full grid grid-cols-12 items-center py-3 px-2 hover:bg-slate-50 rounded-lg text-left transition-colors"
                >
                  <div className="col-span-5 flex items-center gap-3 min-w-0 pr-2">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.shortName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {item.city}, {item.state} · {item.primaryRecommendation.programName}
                      </div>
                    </div>
                  </div>
                  <div className="col-span-2 flex justify-center">
                    <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-mono text-xs font-semibold tabular-nums">
                      {item.totalScore}
                    </span>
                  </div>
                  <div className="col-span-2 text-center font-mono text-xs font-medium text-slate-700 tabular-nums">
                    {item.overallPlacementRatePct !== null ? `${item.overallPlacementRatePct}%` : 'Not Available'}
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <span className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${stageBadge}`}>
                      {crmStage}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Your next moves</h3>
              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 text-[11px] font-semibold">
                {kpis.pendingCount} pending
              </span>
            </div>

            <div className="space-y-2.5">
              {nextMoves.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">All scheduled follow-ups are completed.</p>
              ) : (
                nextMoves.map((fu) => (
                  <button
                    key={fu.id}
                    onClick={() => openCollegeProfile(fu.collegeId, 'overview')}
                    className="w-full flex items-start justify-between gap-3 p-2.5 rounded-xl border border-slate-100 hover:bg-slate-50 text-left"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                        {fu.channel === 'phone' ? (
                          <Phone className="w-3.5 h-3.5" />
                        ) : (
                          <Mail className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">{fu.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {fu.collegeName} · {fu.branch}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                      {fu.dueTime}
                    </span>
                  </button>
                ))
              )}
            </div>

            <button
              onClick={() => setActiveTab('crm')}
              className="mt-3 w-full inline-flex items-center justify-between text-xs font-semibold text-rose-600 hover:text-rose-700 pt-2 border-t border-slate-100"
            >
              <span>View all follow-ups</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Pipeline at a glance</h3>
              <button
                onClick={() => setActiveTab('crm')}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Open CRM
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-xl font-bold text-slate-900 tabular-nums font-display">
                  {pipelineSummary.prospecting}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Prospecting</div>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100">
                <div className="text-xl font-bold text-rose-600 tabular-nums font-display">
                  {pipelineSummary.engaged}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">Engaged</div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <div className="text-xl font-bold text-emerald-700 tabular-nums font-display">
                  {pipelineSummary.partnered}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">Partnered</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Signal Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-3.5">
          <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              Turn placement signals into your next opportunity
              <Sparkles className="w-3.5 h-3.5 text-rose-500" />
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {uncontactedStrongCount} colleges in your workspace have verified placement potential and no active outreach yet.
            </div>
          </div>
        </div>
        <button
          onClick={() => setActiveTab('insights')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 shrink-0"
        >
          Explore insights
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
