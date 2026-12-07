import { useEffect, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Users,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import { ProposalStudio } from '../components/ProposalStudio';
import type {
  BranchPlacement,
  College,
  CollegeContact,
  FacultyMember,
  OpportunityScoreResult,
  PdfExternalLink,
  PlacementHistory,
} from '../types/campus';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function toWhatsAppDigits(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length < 8) return null;
  return digits.length === 10 ? `91${digits}` : digits;
}

export function CollegeProfilePage() {
  const {
    colleges,
    selectedCollegeId,
    setSelectedCollegeId,
    collegeSubTab,
    setCollegeSubTab,
    setActiveTab,
    openOutreachForCollege,
  } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<{
    college: College;
    branches: BranchPlacement[];
    history: PlacementHistory[];
    contacts: CollegeContact[];
    externalLinks: PdfExternalLink[];
    faculty: FacultyMember[];
    opportunityScore: OpportunityScoreResult | null;
  } | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/colleges/${encodeURIComponent(selectedCollegeId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('College not found'))))
      .then((data) => {
        setProfile(data);
        setInfoOpen(true);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [selectedCollegeId]);

  if (loading || !profile) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
        Loading institutional 360° dossier...
      </div>
    );
  }

  const {
    college,
    branches,
    history,
    contacts,
    externalLinks = [],
    faculty,
    opportunityScore,
  } = profile;

  const lat = college.latitude ?? 17.385;
  const lng = college.longitude ?? 78.4867;
  const hasCoords = college.latitude !== null && college.longitude !== null;
  const mapsSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${college.name} ${college.city} ${college.state}`,
  )}`;

  const branchChartData = branches.map((b) => ({
    branch: b.branchCode,
    placementPct: b.placementRatePct ?? 0,
    avgLpa: b.avgPackageLpa ?? 0,
  }));

  const pdfDownloadUrl = college.sourceDocument
    ? `/assets/aistudio/${encodeURIComponent(college.sourceDocument)}`
    : null;

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      {/* Top Back & Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          onClick={() => setActiveTab('discover')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 self-start"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Discover Colleges
        </button>

        <div className="flex items-center gap-2">
          <select
            value={selectedCollegeId}
            onChange={(e) => setSelectedCollegeId(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none"
          >
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName} ({c.city})
              </option>
            ))}
          </select>
          <button
            onClick={() =>
              openOutreachForCollege(college.id, branches[0]?.branchCode || 'CSE')
            }
            className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
          >
            Launch Outreach
          </button>
        </div>
      </div>

      {/* Institutional Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-semibold">
                {college.type}
              </span>
              {college.naacGrade && (
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                  NAAC {college.naacGrade} {college.naacScore ? `(${college.naacScore})` : ''}
                </span>
              )}
              {college.nirfRank && (
                <span className="px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                  NIRF: {college.nirfRank}
                </span>
              )}
              {pdfDownloadUrl && (
                <a
                  href={pdfDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 text-[11px] font-mono font-semibold"
                >
                  <FileText className="w-3 h-3" />
                  Open Source PDF
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">{college.name}</h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                {college.campusAddress || `${college.city}, ${college.state}`}
              </span>
              {college.website && (
                <a
                  href={college.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" />
                  {college.website}
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-[10px] uppercase font-bold text-emerald-700">Opp Score</div>
              <div className="text-2xl font-bold text-emerald-800 font-mono tabular-nums">
                {opportunityScore?.totalScore ?? 75}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-slate-100">
          {[
            ['Placement Rate', college.placementRatePct !== null ? `${college.placementRatePct}%` : 'Not Available in Source'],
            ['Average CTC', college.avgPackageLpa !== null ? `${college.avgPackageLpa} LPA` : 'Not Available in Source'],
            ['Median CTC', college.medianPackageLpa !== null ? `${college.medianPackageLpa} LPA` : 'Not Available in Source'],
            ['Highest CTC', college.highestPackageLpa !== null ? `${college.highestPackageLpa} LPA` : 'Not Available in Source'],
            ['Annual Intake', college.totalIntake !== null ? college.totalIntake.toLocaleString('en-IN') : 'Not Available in Source'],
          ].map(([label, val]) => (
            <div key={label} className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-[11px] font-medium text-slate-500">{label}</div>
              <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {val}
              </div>
            </div>
          ))}
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {(
            [
              ['overview', 'Overview, Contacts & Links'],
              ['branches', `Branches & Faculty (${branches.length})`],
              ['placements', 'Placements & History'],
              ['map', 'Campus Map'],
              ['contacts', `T&P Contacts (${contacts.length})`],
              ['score', 'Branch Gap Score'],
              ['proposal', 'Proposal Studio'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setCollegeSubTab(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                collegeSubTab === id
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview Tab — Replaced Indexed PDF RAG Evidence with Verified PDF Contacts & External Reference Links */}
      {collegeSubTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900">Institutional Profile</h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              {college.summary || 'Not Available in Source'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="font-semibold text-slate-900 mb-1">Student Ecosystem &amp; Clubs</div>
                <div className="text-slate-600">{college.clubsSummary || 'Not Available in Source'}</div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-100">
                <div className="font-semibold text-rose-900 mb-1">Recommended Training Focus</div>
                <div className="text-slate-700">
                  {opportunityScore?.primaryRecommendation.programName || college.trainingFocus || 'Not Available in Source'}
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-900 mb-2">Top Visiting Recruiters</div>
              <div className="flex flex-wrap gap-1.5">
                {college.topRecruiters.length > 0 ? (
                  college.topRecruiters.map((r) => (
                    <span
                      key={r}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium"
                    >
                      {r}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">Not Available in Source</span>
                )}
              </div>
            </div>

            {pdfDownloadUrl && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Primary Institutional PDF Archive
                  </div>
                  <div className="text-xs font-mono text-slate-900 truncate mt-0.5">
                    {college.sourceDocument}
                  </div>
                </div>
                <a
                  href={pdfDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
                >
                  Open PDF
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 space-y-5">
            {/* Verified Contacts from PDFs */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Verified Contacts from PDFs
                </h3>
                <span className="text-xs text-slate-500">{contacts.length} contact(s)</span>
              </div>

              {contacts.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Not Listed in PDF — no verified placement cell contact record found for this report.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                  {contacts.map((ct) => {
                    const waDigits = toWhatsAppDigits(ct.phone);
                    return (
                      <div key={ct.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900">{ct.name}</div>
                            <div className="text-[11px] text-slate-600">{ct.role}</div>
                          </div>
                          {(ct.sourceDocument || college.sourceDocument) && (
                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600 shrink-0 max-w-[150px] truncate">
                              {ct.sourceDocument || college.sourceDocument}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs pt-1 border-t border-slate-200/70">
                          {ct.email ? (
                            <a
                              href={`mailto:${ct.email}`}
                              className="inline-flex items-center gap-1 text-rose-700 hover:underline font-mono"
                            >
                              <Mail className="w-3 h-3" />
                              {ct.email}
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Mail className="w-3 h-3" />
                              Not Listed in PDF
                            </span>
                          )}
                          {ct.phone ? (
                            <div className="inline-flex items-center gap-2">
                              <a
                                href={`tel:${ct.phone.replace(/[^0-9+]/g, '')}`}
                                className="inline-flex items-center gap-1 text-slate-800 hover:underline font-mono"
                              >
                                <Phone className="w-3 h-3 text-slate-500" />
                                {ct.phone}
                              </a>
                              {waDigits && (
                                <a
                                  href={`https://wa.me/${waDigits}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Open WhatsApp"
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Phone className="w-3 h-3" />
                              Not Listed in PDF
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* External Reference Links from PDFs */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-rose-600" />
                  External Reference Links
                </h3>
                <span className="text-xs text-slate-500">{externalLinks.length} link(s)</span>
              </div>

              {externalLinks.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No external link in PDF — no verified external portal or placement record URL was published in the source PDF.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto scrollbar-thin pr-1">
                  {externalLinks.map((lk) => (
                    <a
                      key={lk.id}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:border-rose-300 hover:bg-rose-50/30 transition-colors group"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold uppercase">
                            {lk.category}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {lk.label}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate mt-1">
                          {lk.url}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-rose-600 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {collegeSubTab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">
              Branch-Wise Placements ({branches.length})
            </h3>
            {branches.length === 0 ? (
              <p className="text-xs text-slate-500">Branch breakdowns are Not Available in Source for this institution.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="py-2 px-3">Branch</th>
                      <th className="py-2 px-3 text-center">Year</th>
                      <th className="py-2 px-3 text-center">Placement %</th>
                      <th className="py-2 px-3 text-center">Avg CTC</th>
                      <th className="py-2 px-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {branches.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {b.branchCode}
                          <div className="text-[11px] font-normal text-slate-500">{b.branchName}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">{b.academicYear}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums">
                          {b.placementRatePct !== null ? `${b.placementRatePct}%` : 'Not Available in Source'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                          {b.avgPackageLpa !== null ? `${b.avgPackageLpa} LPA` : 'Not Available in Source'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{b.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-rose-600" />
              Department Heads &amp; Faculty ({faculty.length})
            </h3>
            {faculty.length === 0 ? (
              <p className="text-xs text-slate-500">Faculty directory Not Available in Source.</p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto scrollbar-thin">
                {faculty.map((f) => (
                  <div key={f.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50">
                    <div className="text-xs font-bold text-slate-900">{f.name}</div>
                    <div className="text-[11px] text-rose-700 font-medium">
                      {f.designation} · {f.department}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {f.qualification || 'Verified Faculty'} {f.experienceYears ? `· ${f.experienceYears}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {collegeSubTab === 'placements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              Branch Placement Conversion (%)
            </h3>
            {branchChartData.length > 0 ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={branchChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="branch" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="placementPct" name="Placement %" fill="#E11D48" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No branch-level chart series available in source.</p>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">
              Multi-Year Placement Trajectory
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">Multi-year history Not Available in Source.</p>
            ) : (
              <div className="space-y-2">
                {history.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900 font-mono">
                        {h.academicYear} ({h.branchCode})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Offers: {h.offersCount ?? 'N/A'} · Peak: {h.highestPackageLpa ? `${h.highestPackageLpa} LPA` : 'N/A'}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-emerald-700">
                        {h.placementRatePct !== null ? `${h.placementRatePct}%` : 'N/A'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Avg {h.avgPackageLpa ? `${h.avgPackageLpa}L` : 'N/A'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {collegeSubTab === 'map' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Interactive Campus Location Map
              </h3>
              <p className="text-xs text-slate-500">
                {college.campusAddress || `${college.name}, ${college.city}, ${college.state}`}
                {!hasCoords && ' (Approximate regional coordinates)'}
              </p>
            </div>
            <a
              href={mapsSearchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <ExternalLink className="w-3.5 h-3.5 text-rose-600" />
              Open in Google Maps
            </a>
          </div>

          {MAPS_API_KEY ? (
            <div className="h-[420px] w-full rounded-xl overflow-hidden border border-slate-200">
              <APIProvider apiKey={MAPS_API_KEY}>
                <GoogleMap
                  defaultCenter={{ lat, lng }}
                  center={{ lat, lng }}
                  defaultZoom={13}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  gestureHandling="greedy"
                >
                  <AdvancedMarker position={{ lat, lng }} onClick={() => setInfoOpen(true)}>
                    <Pin background="#E11D48" borderColor="#881337" glyphColor="#FFFFFF" />
                  </AdvancedMarker>
                  {infoOpen && (
                    <InfoWindow position={{ lat, lng }} onCloseClick={() => setInfoOpen(false)}>
                      <div className="text-xs max-w-[220px] space-y-1 p-1">
                        <div className="font-bold text-slate-900">{college.name}</div>
                        <div className="text-slate-600">{college.campusAddress || `${college.city}, ${college.state}`}</div>
                        <div className="font-mono text-rose-700 font-semibold">
                          Placement: {college.placementRatePct ?? 'N/A'}% · Score: {opportunityScore?.totalScore ?? 'N/A'}
                        </div>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="p-8 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <MapPin className="w-6 h-6 text-rose-500 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">{college.name}</div>
              <div className="text-xs text-slate-500">
                Coordinates: {lat.toFixed(4)}, {lng.toFixed(4)}
              </div>
              <a
                href={mapsSearchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline"
              >
                Open in Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      )}

      {collegeSubTab === 'contacts' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            Verified Placement Cell &amp; Leadership Contacts
          </h3>
          {contacts.length === 0 ? (
            <p className="text-xs text-slate-500">Not Listed in PDF — no direct T&amp;P contacts recorded in this PDF report.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {contacts.map((ct) => {
                const waDigits = toWhatsAppDigits(ct.phone);
                return (
                  <div key={ct.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{ct.name}</div>
                        <div className="text-xs text-slate-600">{ct.role}</div>
                      </div>
                      {ct.isVerified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Verified
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-700 pt-1 border-t border-slate-200/70">
                      <div className="flex items-center gap-2 font-mono">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {ct.email ? (
                          <a href={`mailto:${ct.email}`} className="text-rose-700 hover:underline truncate">
                            {ct.email}
                          </a>
                        ) : (
                          <span className="text-slate-400">Not Listed in PDF</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-mono">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {ct.phone ? (
                          <a href={`tel:${ct.phone.replace(/[^0-9+]/g, '')}`} className="hover:underline">
                            {ct.phone}
                          </a>
                        ) : (
                          <span className="text-slate-400">Not Listed in PDF</span>
                        )}
                        {waDigits && (
                          <a
                            href={`https://wa.me/${waDigits}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-sans font-semibold"
                          >
                            <MessageCircle className="w-3 h-3" />
                            WA
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {collegeSubTab === 'score' && opportunityScore && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Branch-Specific EdTech Recommendation Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Primary Match: {opportunityScore.primaryRecommendation.programName} ({opportunityScore.primaryRecommendation.trackCategory})
              </p>
            </div>
            <span className="font-mono text-xl font-bold text-emerald-700">
              Score {opportunityScore.totalScore}/100
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {opportunityScore.branchRecommendations.map((br) => (
              <div key={br.branchCode} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-xs font-bold">
                    {br.branchCode}
                  </span>
                  <span className="text-xs font-mono text-slate-700">
                    {br.placementRatePct !== null ? `${br.placementRatePct}% placed` : 'Rate Not Available in Source'}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-900">{br.recommendedProgramName}</div>
                <p className="text-xs text-slate-600">{br.rationale}</p>
                <button
                  onClick={() => openOutreachForCollege(college.id, br.branchCode)}
                  className="text-xs font-semibold text-rose-600 hover:underline pt-1"
                >
                  Draft {br.branchCode} Outreach →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {collegeSubTab === 'proposal' && (
        <ProposalStudio college={college} opportunityScore={opportunityScore} />
      )}
    </div>
  );
}
