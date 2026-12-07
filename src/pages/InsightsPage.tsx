import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { College, PdfDocumentInfo, RagChunk, ResearchRun } from '../types/campus';

export function InsightsPage() {
  const { openCollegeProfile, refreshWorkspace } = useWorkspace();

  const [query, setQuery] = useState(
    'Compare 2024-25 placements and training gaps for engineering colleges in Kurnool and Hyderabad',
  );
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<{
    run: ResearchRun;
    discoveredColleges: College[];
    warnings: string[];
  } | null>(null);
  const [history, setHistory] = useState<ResearchRun[]>([]);

  const [pdfDocs, setPdfDocs] = useState<PdfDocumentInfo[]>([]);
  const [archiveQuery, setArchiveQuery] = useState('');
  const [archiveHits, setArchiveHits] = useState<RagChunk[]>([]);
  const [reindexing, setReindexing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadMeta = async () => {
    const [histRes, pdfRes] = await Promise.all([
      fetch('/api/research/history').then((r) => r.json()),
      fetch('/api/pdfs').then((r) => r.json()),
    ]);
    setHistory(histRes.runs || []);
    setPdfDocs(pdfRes.documents || []);
  };

  useEffect(() => {
    loadMeta().catch((err) => console.error(err));
  }, []);

  const handleLaunchResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setRunning(true);
    setRunError(null);
    try {
      const res = await fetch('/api/research/grounded', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Institutional research query failed');
      setActiveRun(data);
      await loadMeta();
      await refreshWorkspace();
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Research query failed');
    } finally {
      setRunning(false);
    }
  };

  const handleSearchArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveQuery.trim()) {
      setArchiveHits([]);
      return;
    }
    const res = await fetch(`/api/rag/search?q=${encodeURIComponent(archiveQuery)}&limit=8`).then((r) => r.json());
    setArchiveHits(res.chunks || []);
  };

  const handleReindex = async () => {
    setReindexing(true);
    try {
      await fetch('/api/rag/reindex', { method: 'POST' });
      await loadMeta();
    } finally {
      setReindexing(false);
    }
  };

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      const base64Pdf = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed reading PDF file'));
        reader.readAsDataURL(file);
      });
      await fetch('/api/rag/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, base64Pdf }),
      });
      await loadMeta();
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-[1380px] mx-auto">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Institutional Research &amp; 2021–2025 PDF Archive
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Run verified institutional research queries and browse or open all uploaded 2021–2025 engineering placement reports.
        </p>
      </div>

      {/* Run Grounded Research Query (Clean copy — no exposed provider pipeline) */}
      <form
        onSubmit={handleLaunchResearch}
        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <Globe className="w-4 h-4 text-rose-600" />
            Run Grounded Research Query
          </div>
          <span className="text-xs text-slate-500">Multi-Year PDF Archive &amp; Live Public Verification</span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask any college, branch (e.g., Ashoka ECE), placement, or package research question..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-rose-500"
          />
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold shrink-0"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Launch Research
          </button>
        </div>

        {runError && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {runError}
          </div>
        )}

        {activeRun && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {activeRun.run.sourcesUsed.map((s) => (
                  <span key={s} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold">
                    {s}
                  </span>
                ))}
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                  {activeRun.run.recordsFound} college record(s)
                </span>
              </div>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">{activeRun.run.summary}</p>
            {activeRun.run.dataCaveats.length > 0 && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                {activeRun.run.dataCaveats.join(' · ')}
              </div>
            )}
            {activeRun.discoveredColleges.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {activeRun.discoveredColleges.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openCollegeProfile(c.id, 'overview')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-rose-400 text-xs font-semibold text-slate-800"
                  >
                    {c.shortName} ({c.placementRatePct !== null ? `${c.placementRatePct}%` : 'Not in Source'})
                    <ExternalLink className="w-3 h-3 text-rose-600" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </form>

      {/* Split: Persisted Research Run History + All Institutional PDFs (2021-2025) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Persisted Research History ({history.length})
          </h2>
          <div className="space-y-2.5 max-h-[540px] overflow-y-auto scrollbar-thin pr-1">
            {history.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No research runs recorded yet. Launch a query above to save institutional insights.
              </p>
            ) : (
              history.map((run) => (
                <div key={run.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>{run.mode.toUpperCase()}</span>
                    <span>{run.createdAt.slice(0, 16)}</span>
                  </div>
                  <div className="text-xs font-bold text-slate-900">{run.query}</div>
                  <p className="text-xs text-slate-600 line-clamp-3">{run.summary}</p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {run.sourcesUsed.map((s) => (
                      <span key={s} className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px]">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-rose-600" />
                All Institutional PDFs (2021–2025) ({pdfDocs.length} Reports)
              </h2>
              <p className="text-xs text-slate-500">
                Open source PDF dossiers, search verified placement disclosures, or upload new institutional reports.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleReindex}
                disabled={reindexing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reindexing ? 'animate-spin' : ''}`} />
                Refresh Index
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Indexing...' : 'Upload PDF'}
                <input type="file" accept="application/pdf" className="hidden" onChange={handleUploadPdf} />
              </label>
            </div>
          </div>

          <form onSubmit={handleSearchArchive} className="flex gap-2">
            <input
              value={archiveQuery}
              onChange={(e) => setArchiveQuery(e.target.value)}
              placeholder="Search inside 2021–2025 PDFs (e.g., Ashoka ECE OR VNRVJIET package)..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-rose-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
            >
              <Search className="w-3.5 h-3.5" />
              Search Archive
            </button>
          </form>

          {archiveHits.length > 0 && (
            <div className="space-y-2 max-h-56 overflow-y-auto scrollbar-thin">
              {archiveHits.map((hit) => (
                <div key={hit.id} className="p-3 rounded-xl border border-rose-200 bg-rose-50/40 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-rose-700 truncate">
                      {hit.documentName} · p.{hit.pageNumber} ({hit.academicYear}) — {hit.sectionTitle}
                    </span>
                    <a
                      href={`/assets/aistudio/${encodeURIComponent(hit.documentName)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-rose-700 hover:underline shrink-0"
                    >
                      Open PDF
                    </a>
                  </div>
                  <p className="text-slate-700 line-clamp-3">{hit.content}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto scrollbar-thin pr-1">
            {pdfDocs.map((doc) => (
              <div
                key={doc.documentName}
                className="flex flex-col justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{doc.collegeName}</div>
                      <div className="text-[10px] font-mono text-slate-500 truncate">{doc.documentName}</div>
                    </div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600 shrink-0">
                    {doc.academicYear}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                  <span className="text-[11px] text-slate-500 font-mono">
                    {doc.pages}p · {doc.contactsCount} contacts · {doc.externalLinksCount} links
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {doc.collegeId && (
                      <button
                        type="button"
                        onClick={() => openCollegeProfile(doc.collegeId!, 'overview')}
                        className="text-[11px] font-semibold text-slate-700 hover:text-rose-600"
                      >
                        Profile
                      </button>
                    )}
                    <a
                      href={doc.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold"
                    >
                      Open PDF
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
