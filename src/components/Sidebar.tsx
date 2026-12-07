import {
  BarChart3,
  Columns2,
  GitBranch,
  GraduationCap,
  Home,
  Lightbulb,
  LineChart,
  Mail,
  Search,
  Settings,
  LogOut,
  LogIn,
} from 'lucide-react';
import { useWorkspace, type WorkspaceTab } from '../context/WorkspaceContext';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Discover Colleges', icon: Search },
  { id: 'scores', label: 'Opportunity Scores', icon: BarChart3 },
  { id: 'placements', label: 'Placement Analysis', icon: LineChart },
  { id: 'compare', label: 'Compare Colleges', icon: Columns2 },
  { id: 'outreach', label: 'Proposals & Outreach', icon: Mail },
  { id: 'crm', label: 'CRM Pipeline', icon: GitBranch },
  { id: 'insights', label: 'Insights', icon: Lightbulb },
  { id: 'profile', label: 'Profile & Settings', icon: Settings },
];

export function Sidebar({
  mobileOpen,
  onCloseMobile,
}: {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const {
    activeTab,
    setActiveTab,
    sessionProfile,
    firebaseUser,
    firestoreLiveSynced,
    connectGmailWorkspace,
    signOutSession,
  } = useWorkspace();

  const handleSelect = (id: WorkspaceTab) => {
    setActiveTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <aside
      className={`${
        mobileOpen ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden lg:flex'
      } w-64 shrink-0 flex-col justify-between bg-white border-r border-slate-200 px-3 py-5 select-none`}
    >
      <div>
        <button
          onClick={() => handleSelect('home')}
          className="flex items-center gap-2.5 px-2.5 mb-6 w-full text-left"
        >
          <span className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <GraduationCap className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold tracking-tight text-slate-900 leading-none">
              CampusIntel
            </div>
            <div className="text-[10px] font-medium text-slate-500 truncate mt-1">
              Public Higher Ed Intelligence
            </div>
          </div>
        </button>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeTab === item.id || (activeTab === 'college' && item.id === 'discover');
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-slate-100">
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <div className="flex items-center gap-2 text-[10px] font-semibold tracking-wider uppercase text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            INSTITUTIONAL PORTAL
          </div>
          <div className="text-xs font-semibold text-slate-900 mt-1 truncate">
            {sessionProfile?.organization || 'National Academic Partnership Cell'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
            {firestoreLiveSynced ? 'Live synced via Firestore' : sessionProfile?.department || 'Verified Data Mode'}
          </div>
        </div>

        <div className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50">
          <button
            type="button"
            onClick={() => handleSelect('profile')}
            className="flex items-center gap-2.5 min-w-0 text-left flex-1"
          >
            {sessionProfile?.photoDataUrl ? (
              <img
                src={sessionProfile.photoDataUrl}
                alt={sessionProfile.displayName}
                className="w-7 h-7 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {(sessionProfile?.displayName || 'IO').slice(0, 2).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {sessionProfile?.displayName || firebaseUser?.displayName || 'Institutional Officer'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {sessionProfile?.designation || sessionProfile?.email || 'Officer Profile'}
              </div>
            </div>
          </button>
          {sessionProfile?.signedIn ? (
            <button
              onClick={() => signOutSession()}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => connectGmailWorkspace()}
              title="Connect Google Workspace"
              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            >
              <LogIn className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
