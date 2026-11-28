'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Header, WorkspaceTab } from '@/components/layout/Header';
import { CANDIDATES } from '@/lib/candidates';
import { CandidateCareerProfile, CandidateProfileSummary } from '@/types/domain';
import { getBackendHealth, listProfiles, getCandidateProfile } from '@/lib/api';
import { DiscoveryWorkspace } from '@/components/workspaces/DiscoveryWorkspace';
import { ProfileWorkspace } from '@/components/workspaces/ProfileWorkspace';
import { MarketIntelligenceWorkspace } from '@/components/workspaces/MarketIntelligenceWorkspace';
import { ActivityWorkspace } from '@/components/workspaces/ActivityWorkspace';
import { OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { applyTheme, ThemeMode, useIsDarkMode } from '@/lib/theme';
import { AlertTriangle, Loader2, X } from 'lucide-react';

const KNOWN_DEMO_IDS = new Set([
  'maya-chen-junior',
  'usr_cand_student_02',
  'alex-rivera-fullstack',
  'usr_cand_backend_01',
  'aarav-sharma-fresher',
  'usr-api-demo',
  'usr_explanation_test_01',
]);

export default function Home() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('discover');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [candidateProfile, setCandidateProfile] = useState<CandidateCareerProfile | null>(null);
  const [candidateSummaries, setCandidateSummaries] = useState<CandidateProfileSummary[]>([]);
  const [candidateName, setCandidateName] = useState<string>('Candidate');
  const [candidateHeadline, setCandidateHeadline] = useState<string>('Candidate Profile');
  const [backendOnline, setBackendOnline] = useState<boolean>(true);
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(true);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const isDarkMode = useIsDarkMode();

  const handleToggleTheme = () => {
    const nextMode: ThemeMode = isDarkMode ? 'light' : 'dark';
    applyTheme(nextMode);
  };

  // Load a candidate profile from backend repository
  const loadProfile = useCallback(async (userId: string) => {
    setIsLoadingProfile(true);
    setProfileLoadError(null);
    try {
      const profile = await getCandidateProfile(userId);
      setCandidateProfile(profile);
      setSelectedCandidateId(profile.user_id);
      const name = profile.display_name || profile.user_id;
      setCandidateName(name);
      const targetTitle = profile.target_career_paths[0]?.title || 'Candidate';
      setCandidateHeadline(targetTitle);
      setShowOnboarding(false);
    } catch (err: unknown) {
      // If backend lookup fails but it's a known demo, check local fixture
      if (CANDIDATES[userId]) {
        const demo = CANDIDATES[userId];
        setCandidateProfile(demo.profile);
        setSelectedCandidateId(demo.id);
        setCandidateName(demo.name);
        setCandidateHeadline(demo.headline);
        setShowOnboarding(false);
      } else {
        setProfileLoadError(
          err instanceof Error ? err.message : `Unable to load profile '${userId}'.`
        );
      }
    } finally {
      setIsLoadingProfile(false);
    }
  }, []);

  // Check health and discover stored profiles on startup
  useEffect(() => {
    let isMounted = true;

    async function init() {
      let online = false;
      try {
        const health = await getBackendHealth();
        online = health.status === 'ok' || health.status === 'degraded';
        if (isMounted) setBackendOnline(online);
      } catch {
        if (isMounted) setBackendOnline(false);
      }

      if (!online) {
        const defaultDemo = CANDIDATES['maya-chen-junior'];
        if (isMounted) {
          setCandidateProfile(defaultDemo.profile);
          setSelectedCandidateId(defaultDemo.id);
          setCandidateName(defaultDemo.name);
          setCandidateHeadline(defaultDemo.headline);
          setIsLoadingProfile(false);
        }
        return;
      }

      try {
        const summaries = await listProfiles();
        if (!isMounted) return;
        setCandidateSummaries(summaries);

        const realProfiles = summaries.filter((s) => !KNOWN_DEMO_IDS.has(s.user_id));
        const demoProfiles = summaries.filter((s) => KNOWN_DEMO_IDS.has(s.user_id));

        // Find the first usable candidate profile (one that actually has skills extracted/saved)
        let activeProfile: CandidateCareerProfile | null = null;
        for (const s of realProfiles) {
          try {
            const p = await getCandidateProfile(s.user_id);
            if (p && p.assessed_skills && p.assessed_skills.length > 0) {
              activeProfile = p;
              break;
            }
          } catch {
            // continue checking
          }
        }

        if (!activeProfile) {
          for (const s of demoProfiles) {
            try {
              const p = await getCandidateProfile(s.user_id);
              if (p && p.assessed_skills && p.assessed_skills.length > 0) {
                activeProfile = p;
                break;
              }
            } catch {
              // continue checking
            }
          }
        }

        if (!isMounted) return;

        if (activeProfile && activeProfile.assessed_skills.length > 0) {
          setCandidateProfile(activeProfile);
          setSelectedCandidateId(activeProfile.user_id);
          setCandidateName(activeProfile.display_name || activeProfile.user_id);
          setCandidateHeadline(activeProfile.target_career_paths[0]?.title || 'Candidate');
          setShowOnboarding(false);
        } else {
          setCandidateProfile(null);
          setShowOnboarding(true);
        }
      } catch {
        if (isMounted) setShowOnboarding(true);
      } finally {
        if (isMounted) setIsLoadingProfile(false);
      }
    }

    init();
    return () => {
      isMounted = false;
    };
  }, []);

  // Handle switching candidates
  const handleSelectCandidate = async (userId: string) => {
    if (userId === '__NEW_PROFILE__') {
      setShowOnboarding(true);
      return;
    }
    await loadProfile(userId);
  };

  // Called when onboarding completes
  const handleProfileCreated = (newProfile: CandidateCareerProfile) => {
    setCandidateProfile(newProfile);
    setSelectedCandidateId(newProfile.user_id);
    setCandidateName(newProfile.display_name || newProfile.user_id);
    const targetTitle = newProfile.target_career_paths[0]?.title || 'Candidate';
    setCandidateHeadline(targetTitle);
    setShowOnboarding(false);
    setActiveTab('discover');

    // Refresh summary list
    listProfiles().then((res) => setCandidateSummaries(res)).catch(() => {});
  };

  // Cross-workspace navigation handler
  const handleNavigateTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const demoSummaries = candidateSummaries.filter((s) => KNOWN_DEMO_IDS.has(s.user_id));

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col font-sans text-zinc-900 dark:text-zinc-100 antialiased selection:bg-teal-500 selection:text-white">
      {/* Top Application Header */}
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        candidateName={candidateName}
        candidateRole={candidateHeadline}
        candidateId={selectedCandidateId}
        backendOnline={backendOnline}
        isDarkMode={isDarkMode}
        onToggleTheme={handleToggleTheme}
        candidateSummaries={candidateSummaries}
        onSelectCandidate={handleSelectCandidate}
        onNewProfile={() => setShowOnboarding(true)}
        onOpenUploadResume={() => {
          setActiveTab('profile');
        }}
      />

      {/* Main Workstation Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-8 space-y-6">
        {!backendOnline && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Backend API is currently unreachable at the configured endpoint. Showing offline demo fallback data; live discovery and saving require the FastAPI backend.
            </span>
          </div>
        )}

        {profileLoadError && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{profileLoadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setProfileLoadError(null)}
              className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isLoadingProfile ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
            <span className="text-xs font-mono text-zinc-500">Connecting to JobFalcon local repository...</span>
          </div>
        ) : showOnboarding || !candidateProfile ? (
          <ErrorBoundary workspaceName="Onboarding" onReset={() => setShowOnboarding(true)}>
            <OnboardingScreen
              onProfileCreated={handleProfileCreated}
              onExploreIndianDemo={() => loadProfile('aarav-sharma-fresher')}
              onExploreDemo={
                demoSummaries.length > 0 || Object.keys(CANDIDATES).length > 0
                  ? () => {
                      const fallbackId = demoSummaries[0]?.user_id || 'maya-chen-junior';
                      loadProfile(fallbackId);
                    }
                  : undefined
              }
            />
          </ErrorBoundary>
        ) : (
          <>
            {/* Active Workspace View: Four Integrated Primary Product Destinations */}
            {activeTab === 'discover' && (
              <ErrorBoundary key={`eb-discover-${selectedCandidateId}`} workspaceName="Discovery Workspace">
                <DiscoveryWorkspace
                  key={selectedCandidateId}
                  candidateProfile={candidateProfile}
                  candidateName={candidateName}
                  onNavigateTab={handleNavigateTab}
                />
              </ErrorBoundary>
            )}

            {(activeTab === 'career' || activeTab === 'profile') && (
              <ErrorBoundary key={`eb-profile-${selectedCandidateId}`} workspaceName="Career Profile">
                <ProfileWorkspace
                  key={selectedCandidateId + '_' + (candidateProfile.profile_version || 0)}
                  candidateProfile={candidateProfile}
                  candidateName={candidateName}
                  onNavigateTab={handleNavigateTab}
                  onProfileUpdated={(updated) => {
                    setCandidateProfile(updated);
                    setCandidateName(updated.display_name || updated.user_id);
                    listProfiles().then(setCandidateSummaries).catch(() => {});
                  }}
                />
              </ErrorBoundary>
            )}

            {activeTab === 'market' && (
              <ErrorBoundary key={`eb-market-${selectedCandidateId}`} workspaceName="Market Intelligence">
                <MarketIntelligenceWorkspace
                  key={selectedCandidateId}
                  candidateProfile={candidateProfile}
                  candidateName={candidateName}
                />
              </ErrorBoundary>
            )}

            {activeTab === 'activity' && (
              <ErrorBoundary key={`eb-activity-${selectedCandidateId}`} workspaceName="Activity & History">
                <ActivityWorkspace
                  key={selectedCandidateId}
                  candidateProfile={candidateProfile}
                  candidateName={candidateName}
                  onNavigateTab={handleNavigateTab}
                />
              </ErrorBoundary>
            )}
          </>
        )}
      </main>

      {/* Precision Career Intelligence Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-6 mt-12 mb-16 lg:mb-0 text-xs transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-3 text-zinc-500">
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">JobFalcon V1</span>
            <span>•</span>
            <span>Evidence-First Career Intelligence</span>
            <span>•</span>
            <span>Local Workstation</span>
          </div>

          <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-4 text-zinc-500 font-mono text-[11px]">
            <span>100% Deterministic Gating</span>
            <span>•</span>
            <span>Zero Hallucinated Metrics</span>
            <span>•</span>
            <span>Verifiable Evidence Records</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
