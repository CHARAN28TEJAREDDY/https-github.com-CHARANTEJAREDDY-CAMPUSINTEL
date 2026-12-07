import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Save,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { exportProposalDocx, exportProposalPdf } from '../lib/exportDocs';
import type { College, OpportunityScoreResult, Proposal, ProposalSection } from '../types/campus';

const PROPOSAL_TEMPLATES = [
  { id: 'campus-training', name: 'Campus Training Proposal', focus: 'Branch-Aligned Placement Upskilling' },
  { id: 'coe-lab', name: 'Center of Excellence (CoE) Lab MOU', focus: 'Embedded / Cloud / AI Lab Infrastructure' },
  { id: 'finishing-school', name: 'Final-Year Finishing School', focus: 'Aptitude, Neo-PAT & Interview Readiness' },
  { id: 'internship-bootcamp', name: 'Summer Internship Bootcamp', focus: '8-Week Credit-Linked Industry Cohort' },
  { id: 'vlsi-embedded', name: 'Core ECE/EEE VLSI & IoT Track', focus: 'RTL Design, Embedded Linux & Smart Grid' },
  { id: 'ai-ds-sprint', name: 'Applied GenAI & Data Engineering', focus: 'Python, RAG, MLOps & Portfolio Sprints' },
  { id: 'faculty-fdp', name: 'Faculty Development Program (FDP)', focus: 'NEP-Aligned Pedagogical Modernization' },
  { id: 'executive-brief', name: '1-Page Executive Partnership Brief', focus: 'Fast-Track Principal & TPO Approval' },
];

export function ProposalStudio({
  college,
  opportunityScore,
}: {
  college: College;
  opportunityScore: OpportunityScoreResult | null;
}) {
  const { proposals, saveProposalMeta, openOutreachForCollege, sessionProfile } = useWorkspace();

  const collegeProposals = proposals.filter((p) => p.collegeId === college.id);
  const [activeProposal, setActiveProposal] = useState<Proposal | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState('campus-training');
  const [saving, setSaving] = useState(false);
  const [improvingId, setImprovingId] = useState<string | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const buildFreshProposal = (templateId: string): Proposal => {
    const tpl = PROPOSAL_TEMPLATES.find((t) => t.id === templateId) || PROPOSAL_TEMPLATES[0];
    const recProg = opportunityScore?.primaryRecommendation.programName || college.trainingFocus || 'Branch-Aligned Technical Readiness';
    const topBranches = opportunityScore?.offeredBranches?.slice(0, 4).join(', ') || 'CSE, ECE, EEE';
    const topBranchGap = opportunityScore?.branchRecommendations?.[0];

    const sections: ProposalSection[] = [
      {
        id: 'exec-summary',
        title: '1. Executive Summary',
        content: `This partnership proposal is prepared for ${college.name} (${college.city}, ${college.state}) by CampusIntel Training Partners. Based on verified 2021–2025 placement indicators (${college.placementRatePct !== null ? `${college.placementRatePct}% overall placement` : 'institutional dossier'}, ${college.highestPackageLpa !== null ? `${college.highestPackageLpa} LPA peak CTC` : 'corporate recruiter benchmark'}), our proposed engagement deploys ${recProg} tailored specifically to ${topBranches} cohorts.`,
      },
      {
        id: 'gap-diagnosis',
        title: '2. Identified Branch Skill Gaps & Objectives',
        content: topBranchGap
          ? `Diagnostic evaluation identifies ${topBranchGap.branchCode} (${topBranchGap.placementRatePct !== null ? `${topBranchGap.placementRatePct}% placed` : 'verified deficit'}) as a prime lever for structured intervention. Deploying ${topBranchGap.recommendedProgramName} directly closes ${topBranchGap.rationale}`
          : `Our objective is to lift multi-tier coding & core engineering clearance rates across ${topBranches} through diagnostic baselines, live sandboxed labs, and verified GitHub portfolio capstones.`,
      },
      {
        id: 'delivery-plan',
        title: '3. Delivery Methodology & TPO Analytics',
        content: `70% hands-on lab execution paired with automated CI/CD grading and weekly TPO progress scorecards. Delivery aligns seamlessly with ${college.affiliation || 'autonomous'} semester exam calendars via evening or weekend sprint cohorts.`,
      },
      {
        id: 'expected-outcomes',
        title: '4. Expected Outcomes & Success Metrics',
        content: `Target 85%+ cohort completion, 80%+ mock corporate assessment clearance, minimum 2 deployed capstone projects per student, and searchable digital placement dossiers delivered directly to the ${college.shortName} T&P Cell.`,
      },
    ];

    const now = new Date().toISOString();
    return {
      id: `prop_${Date.now()}`,
      refNumber: `CI-${new Date().getFullYear()}-${college.shortName.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()}-${String(Date.now()).slice(-3)}`,
      collegeId: college.id,
      collegeName: college.name,
      templateId: tpl.id,
      templateName: tpl.name,
      title: `${tpl.name} — ${college.shortName}`,
      preparedByOrg: sessionProfile?.organization || 'National Academic Partnership Cell',
      authorName: sessionProfile?.displayName || 'Institutional Officer',
      authorRole: sessionProfile?.designation || 'Academic Partnership Officer',
      authorEmail: sessionProfile?.email || 'officer.tpo@he-directorate.gov.in',
      authorPhone: '+91-98490-00100',
      branchFocus: topBranches,
      recommendedPrograms: opportunityScore?.branchRecommendations
        ? Array.from(new Set(opportunityScore.branchRecommendations.map((b) => b.recommendedProgramName))).slice(0, 3)
        : [recProg],
      commercialTerms: {
        feePerStudent: '[Editable: Fee per Student in INR, e.g. ₹5,500]',
        minimumBatchSize: '[Editable: Minimum Batch Size, e.g. 60 Students]',
        totalEstimatedCost: '[Editable: Total Estimated Cost]',
        paymentMilestones: '40% Signing · 30% Mid-Program · 30% Completion',
        taxes: 'Applicable GST as per prevailing norms',
        trainingDuration: '10 Weeks (120 Hours)',
        proposedStartDate: '[Editable: Proposed Cohort Start Date]',
      },
      sections,
      version: 1,
      status: 'Draft',
      createdAt: now,
      updatedAt: now,
    };
  };

  useEffect(() => {
    if (collegeProposals.length > 0) {
      setActiveProposal(collegeProposals[0]);
    } else {
      setActiveProposal(buildFreshProposal('campus-training'));
    }
  }, [college.id]);

  if (!activeProposal) return null;

  const handleCreateNewFromTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    setActiveProposal(buildFreshProposal(templateId));
    setSaveBanner(null);
  };

  const handleSave = async (bumpVersion = false) => {
    setSaving(true);
    setSaveBanner(null);
    try {
      const existsInDb = collegeProposals.some((p) => p.id === activeProposal.id);
      if (!existsInDb) {
        const res = await fetch('/api/proposals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(activeProposal),
        });
        const data = await res.json();
        const saved = { ...activeProposal, refNumber: data.refNumber || activeProposal.refNumber };
        setActiveProposal(saved);
        await saveProposalMeta(saved);
        setSaveBanner(`Saved proposal ${saved.refNumber} (v${saved.version})`);
      } else {
        const res = await fetch(`/api/proposals/${encodeURIComponent(activeProposal.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...activeProposal, bumpVersion }),
        });
        const data = await res.json();
        const updated = { ...activeProposal, version: data.version || activeProposal.version };
        setActiveProposal(updated);
        await saveProposalMeta(updated);
        setSaveBanner(`Updated ${updated.refNumber} to v${updated.version}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleImproveSection = async (sec: ProposalSection) => {
    setImprovingId(sec.id);
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(activeProposal.id)}/improve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionTitle: sec.title,
          currentContent: sec.content,
          collegeName: college.name,
          branchFocus: activeProposal.branchFocus,
        }),
      });
      const data = await res.json();
      if (data.improvedContent) {
        setActiveProposal((prev) =>
          prev
            ? {
                ...prev,
                sections: prev.sections.map((s) =>
                  s.id === sec.id ? { ...s, content: data.improvedContent } : s,
                ),
              }
            : prev,
        );
      }
    } finally {
      setImprovingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                {activeProposal.refNumber}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                v{activeProposal.version} · {activeProposal.status}
              </span>
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900 mt-1.5">
              {activeProposal.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleSave(false)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Draft
            </button>
            <button
              onClick={() => handleSave(true)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              + Bump Version
            </button>
            <button
              onClick={() => exportProposalPdf(activeProposal)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-rose-600" />
              Export PDF
            </button>
            <button
              onClick={() => exportProposalDocx(activeProposal)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <FileText className="w-3.5 h-3.5 text-slate-600" />
              Export DOCX
            </button>
            <button
              onClick={() =>
                openOutreachForCollege(
                  college.id,
                  activeProposal.branchFocus.split(',')[0]?.trim() || 'CSE',
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              Send in Outreach
            </button>
          </div>
        </div>

        {saveBanner && (
          <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            <CheckCircle2 className="w-4 h-4" />
            {saveBanner}
          </div>
        )}

        {/* Saved Proposals & 8 Template Switcher */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Create From 8 Institutional Templates
            </label>
            <div className="flex gap-2">
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white outline-none"
              >
                {PROPOSAL_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.focus}
                  </option>
                ))}
              </select>
              <button
                onClick={() => handleCreateNewFromTemplate(selectedTemplateId)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Load
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Existing Saved Proposals for {college.shortName} ({collegeProposals.length})
            </label>
            <select
              value={activeProposal.id}
              onChange={(e) => {
                const found = collegeProposals.find((p) => p.id === e.target.value);
                if (found) setActiveProposal(found);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white outline-none"
            >
              {!collegeProposals.some((p) => p.id === activeProposal.id) && (
                <option value={activeProposal.id}>
                  [Unsaved Draft] {activeProposal.refNumber} · {activeProposal.templateName}
                </option>
              )}
              {collegeProposals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.refNumber} (v{p.version} · {p.status}) — {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Commercial Placeholders */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h4 className="font-display text-sm font-bold text-slate-900">
          Commercial Terms &amp; Schedule Placeholders
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {(
            [
              ['feePerStudent', 'Fee per Student'],
              ['minimumBatchSize', 'Minimum Batch Size'],
              ['totalEstimatedCost', 'Total Estimated Cost'],
              ['paymentMilestones', 'Payment Milestones'],
              ['trainingDuration', 'Training Duration'],
              ['proposedStartDate', 'Proposed Start Date'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">{label}</label>
              <input
                value={activeProposal.commercialTerms[key]}
                onChange={(e) =>
                  setActiveProposal((prev) =>
                    prev
                      ? {
                          ...prev,
                          commercialTerms: { ...prev.commercialTerms, [key]: e.target.value },
                        }
                      : prev,
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none focus:border-rose-500"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Structured Sections with AI Refinement */}
      <div className="space-y-3">
        {activeProposal.sections.map((sec) => (
          <div key={sec.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <input
                value={sec.title}
                onChange={(e) =>
                  setActiveProposal((prev) =>
                    prev
                      ? {
                          ...prev,
                          sections: prev.sections.map((s) =>
                            s.id === sec.id ? { ...s, title: e.target.value } : s,
                          ),
                        }
                      : prev,
                  )
                }
                className="font-display text-sm font-bold text-slate-900 outline-none flex-1"
              />
              <button
                onClick={() => handleImproveSection(sec)}
                disabled={improvingId === sec.id}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold shrink-0"
              >
                {improvingId === sec.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                AI Refine Content
              </button>
            </div>
            <textarea
              rows={4}
              value={sec.content}
              onChange={(e) =>
                setActiveProposal((prev) =>
                  prev
                    ? {
                        ...prev,
                        sections: prev.sections.map((s) =>
                          s.id === sec.id ? { ...s, content: e.target.value } : s,
                        ),
                      }
                    : prev,
                )
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-700 leading-relaxed outline-none focus:border-rose-500"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
