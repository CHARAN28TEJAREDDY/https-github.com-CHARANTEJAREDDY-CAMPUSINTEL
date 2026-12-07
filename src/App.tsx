import { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { AuthOnboardingGate } from './components/AuthOnboardingGate';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { useWorkspace } from './context/WorkspaceContext';
import { HomePage } from './pages/HomePage';
import { DiscoverPage } from './pages/DiscoverPage';
import { CollegeProfilePage } from './pages/CollegeProfilePage';
import { OpportunityScoresPage } from './pages/OpportunityScoresPage';
import { PlacementAnalysisPage } from './pages/PlacementAnalysisPage';
import { CompareCollegesPage } from './pages/CompareCollegesPage';
import { OutreachStudioPage } from './pages/OutreachStudioPage';
import { CrmPipelinePage } from './pages/CrmPipelinePage';
import { InsightsPage } from './pages/InsightsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';

export default function App() {
  const { activeTab, sessionProfile, liveAnnouncement } = useWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(() =>
    Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded),
  );

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  if (!sessionProfile?.signedIn || !sessionProfile.onboardingCompleted) {
    return <AuthOnboardingGate />;
  }

  const renderPage = () => {
    switch (activeTab) {
      case 'home':
        return <HomePage />;
      case 'discover':
        return <DiscoverPage />;
      case 'college':
        return <CollegeProfilePage />;
      case 'scores':
        return <OpportunityScoresPage />;
      case 'placements':
        return <PlacementAnalysisPage />;
      case 'compare':
        return <CompareCollegesPage />;
      case 'outreach':
        return <OutreachStudioPage />;
      case 'crm':
        return <CrmPipelinePage />;
      case 'insights':
        return <InsightsPage />;
      case 'profile':
        return <ProfileSettingsPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="min-h-screen flex text-slate-900">
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Google Maps Platform demo key quota limit reached or billing check triggered.
              </span>
            </div>
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
            >
              Quota Resolution Guide
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="flex-1 p-4 sm:p-6 lg:p-7 overflow-y-auto">
          {renderPage()}
        </main>
      </div>
    </div>
  );
}
