import { useEffect, useMemo, useState } from 'react';
import { Bell, FileText, HelpCircle, Menu, Plus, Search, X } from 'lucide-react';
import { useWorkspace, type WorkspaceTab } from '../context/WorkspaceContext';

const TAB_TITLES: Record<WorkspaceTab, string> = {
  home: 'Home',
  discover: 'Discover Colleges',
  college: 'College 360° Profile',
  scores: 'Opportunity Scores',
  placements: 'Placement Analysis',
  compare: 'Compare Colleges',
  outreach: 'Proposals & Outreach',
  crm: 'CRM Pipeline',
  insights: 'Insights',
  profile: 'Profile & Settings',
};

export function TopBar({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const {
    activeTab,
    setActiveTab,
    colleges,
    proposals,
    followups,
    selectedCollegeId,
    openCollegeProfile,
  } = useWorkspace();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const selectedCollege = useMemo(
    () => colleges.find((c) => c.id === selectedCollegeId),
    [colleges, selectedCollegeId],
  );

  const pendingFollowups = useMemo(
    () => followups.filter((f) => f.status === 'Pending'),
    [followups],
  );

  const filteredColleges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return colleges.slice(0, 6);
    return colleges
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.state.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [colleges, searchQuery]);

  const filteredProposals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return proposals.slice(0, 3);
    return proposals
      .filter(
        (p) =>
          p.refNumber.toLowerCase().includes(q) ||
          p.collegeName.toLowerCase().includes(q) ||
          p.title.toLowerCase().includes(q),
      )
      .slice(0, 4);
  }, [proposals, searchQuery]);

  return (
    <>
      <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
            <button
              onClick={() => setActiveTab('home')}
              className="hover:text-slate-900 transition-colors"
            >
              Workspace
            </button>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-900 truncate">
              {activeTab === 'college' && selectedCollege
                ? selectedCollege.shortName
                : TAB_TITLES[activeTab]}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setSearchOpen(true)}
            className="hidden sm:flex items-center justify-between gap-6 px-3 py-1.5 w-64 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white text-xs text-slate-500 transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              Search colleges, proposals…
            </span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-500">
              ⌘ K
            </kbd>
          </button>

          <button
            onClick={() => setActiveTab('insights')}
            title="Institutional PDF Archive & Research Help"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              onClick={() => setNotifOpen((p) => !p)}
              title="Follow-ups Due"
              className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              <Bell className="w-4 h-4" />
              {pendingFollowups.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-600" />
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-40">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Pending Follow-ups ({pendingFollowups.length})
                  </span>
                  <button
                    onClick={() => {
                      setNotifOpen(false);
                      setActiveTab('crm');
                    }}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Open CRM
                  </button>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {pendingFollowups.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">No pending follow-ups.</p>
                  ) : (
                    pendingFollowups.slice(0, 5).map((fu) => (
                      <button
                        key={fu.id}
                        onClick={() => {
                          setNotifOpen(false);
                          openCollegeProfile(fu.collegeId, 'overview');
                        }}
                        className="w-full text-left p-2 rounded-lg border border-slate-100 hover:bg-slate-50"
                      >
                        <div className="text-xs font-medium text-slate-900 truncate">{fu.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {fu.collegeName} · {fu.dueDate} {fu.dueTime}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => openCollegeProfile(selectedCollegeId, 'proposal')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New proposal
          </button>
        </div>
      </header>

      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-start justify-center pt-20 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search colleges by name, city, state or proposal reference..."
                className="flex-1 text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-3 space-y-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1.5">
                  Institutions ({filteredColleges.length})
                </div>
                <div className="space-y-1">
                  {filteredColleges.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setSearchOpen(false);
                        openCollegeProfile(c.id, 'overview');
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-50 text-left"
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-900">{c.name}</div>
                        <div className="text-xs text-slate-500">
                          {c.city}, {c.state} · {c.type}
                        </div>
                      </div>
                      <span className="text-xs font-mono text-slate-600 tabular-nums">
                        {c.placementRatePct !== null ? `${c.placementRatePct}%` : 'N/A'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {filteredProposals.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1.5">
                    Proposals
                  </div>
                  <div className="space-y-1">
                    {filteredProposals.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setSearchOpen(false);
                          openCollegeProfile(p.collegeId, 'proposal');
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-50 text-left"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">{p.title}</div>
                            <div className="text-xs text-slate-500 font-mono">{p.refNumber}</div>
                          </div>
                        </div>
                        <span className="text-xs text-slate-500">{p.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
