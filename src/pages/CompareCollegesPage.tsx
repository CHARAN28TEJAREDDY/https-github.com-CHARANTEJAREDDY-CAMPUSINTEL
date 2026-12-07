import { useState } from 'react';
import { ArrowRight, Columns2, Loader2, Sparkles } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export function CompareCollegesPage() {
  const { colleges, scores, openCollegeProfile, openOutreachForCollege } = useWorkspace();

  const [collegeA, setCollegeA] = useState(colleges[0]?.id || 'vnrvjiet-hyderabad');
  const [collegeB, setCollegeB] = useState(colleges[1]?.id || 'cbit-hyderabad');
  const [collegeC, setCollegeC] = useState<string>('NONE');

  const [aiLoading, setAiLoading] = useState(false);
  const [aiComparison, setAiComparison] = useState<{
    strongerCollegeComparison: string;
    copingUpAnalysis: string;
    dataCaveats: string[];
  } | null>(null);

  const selectedIds = [collegeA, collegeB, collegeC !== 'NONE' ? collegeC : null].filter(
    (x): x is string => Boolean(x),
  );
  const selectedColleges = selectedIds
    .map((id) => colleges.find((c) => c.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const runSideBySideAi = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/placements/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeId: collegeA,
          compareCollegeId: collegeB,
        }),
      });
      const data = await res.json();
      setAiComparison(data);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Compare Colleges</h1>
          <p className="text-sm text-slate-500 mt-1">
            Side-by-side institutional metrics, branch recommendations, and coping-up strength comparison.
          </p>
        </div>

        <button
          onClick={runSideBySideAi}
          disabled={aiLoading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold self-start"
        >
          {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          Run Comparative AI Analysis
        </button>
      </div>

      {/* Selectors */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">Institution 1</label>
          <select
            value={collegeA}
            onChange={(e) => setCollegeA(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none"
          >
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.city})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">Institution 2</label>
          <select
            value={collegeB}
            onChange={(e) => setCollegeB(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none"
          >
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.city})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">Institution 3 (Optional)</label>
          <select
            value={collegeC}
            onChange={(e) => setCollegeC(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none"
          >
            <option value="NONE">None</option>
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.city})
              </option>
            ))}
          </select>
        </div>
      </div>

      {aiComparison && (
        <div className="bg-white border border-rose-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 uppercase">
              <Columns2 className="w-3.5 h-3.5" />
              Quantitative Comparison Verdict
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{aiComparison.strongerCollegeComparison}</p>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
            <div className="text-xs font-bold text-emerald-700 uppercase">
              Student Coping-Up &amp; Support Advantage
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{aiComparison.copingUpAnalysis}</p>
          </div>
        </div>
      )}

      {/* Comparison Matrix */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="py-3.5 px-4 text-slate-500 font-semibold uppercase w-48">Metric</th>
              {selectedColleges.map((c) => (
                <th key={c.id} className="py-3.5 px-4 font-display text-sm font-bold text-slate-900">
                  <div>{c.shortName}</div>
                  <div className="text-[11px] font-normal text-slate-500">
                    {c.city}, {c.state}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(
              [
                ['Institution Type', (c) => c.type],
                ['NAAC / NIRF', (c) => `${c.naacGrade || 'N/A'} · ${c.nirfRank || 'Unranked'}`],
                ['Placement Rate', (c) => (c.placementRatePct !== null ? `${c.placementRatePct}%` : 'Not Available')],
                ['Average CTC', (c) => (c.avgPackageLpa !== null ? `${c.avgPackageLpa} LPA` : 'Not Available')],
                ['Median CTC', (c) => (c.medianPackageLpa !== null ? `${c.medianPackageLpa} LPA` : 'Not Available')],
                ['Highest CTC', (c) => (c.highestPackageLpa !== null ? `${c.highestPackageLpa} LPA` : 'Not Available')],
                ['Annual Intake', (c) => (c.totalIntake !== null ? c.totalIntake.toLocaleString('en-IN') : 'Not Available')],
                ['Opportunity Score', (c) => String(scores.find((s) => s.collegeId === c.id)?.totalScore ?? 'N/A')],
                [
                  'Recommended Track',
                  (c) => scores.find((s) => s.collegeId === c.id)?.primaryRecommendation.programName || 'N/A',
                ],
                ['Clubs & Support', (c) => c.clubsSummary || 'Not Available'],
              ] as Array<[string, (c: (typeof selectedColleges)[number]) => string]>
            ).map(([label, getter]) => (
              <tr key={label}>
                <td className="py-3 px-4 font-semibold text-slate-700 bg-slate-50/40">{label}</td>
                {selectedColleges.map((c) => (
                  <td key={c.id} className="py-3 px-4 text-slate-800">
                    {getter(c)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td className="py-3 px-4 font-semibold text-slate-700 bg-slate-50/40">Actions</td>
              {selectedColleges.map((c) => (
                <td key={c.id} className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openCollegeProfile(c.id, 'overview')}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
                    >
                      360° Profile
                    </button>
                    <button
                      onClick={() => openOutreachForCollege(c.id, 'CSE')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold"
                    >
                      Pitch <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
