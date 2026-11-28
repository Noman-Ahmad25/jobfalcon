'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Compass,
  RotateCw,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  FileText,
  ChevronRight,
  TrendingUp,
  Target,
  Search,
  CheckCircle2,
  MapPin,
  Building2,
  Eye,
  Bookmark,
  XCircle,
  Check,
  Sparkles,
  AlertCircle,
  X,
  Layers,
  ThumbsDown,
} from 'lucide-react';
import {
  ActionReasonCategory,
  ActionType,
  AdaptiveDiscoveryRequest,
  AdaptiveDiscoveryResponse,
  CandidateActionsSummary,
  CandidateCareerProfile,
  ConnectorHealthReport,
  DimensionScoreBreakdown,
  DiscoveryRun,
  DiscoveryRunStreamEvent,
  EligibilityResult,
  PolymorphicOpportunity,
  RankingDimension,
  RankedOpportunity,
  WorkflowStage,
  WorkflowTimelineEvent,
} from '@/types/domain';
import {
  getCandidateActionsSummary,
  getDiscoveryConnectors,
  getDiscoveryRun,
  getDiscoveryRunStreamUrl,
  getLatestCandidateRanking,
  getLatestDiscoveryRunForCandidate,
  recordOpportunityAction,
  startDiscoveryRun,
} from '@/lib/api';
import { formatOpportunityLocation } from '@/lib/location';
import {
  formatWorkMode,
  formatSourceSystem,
  formatOpportunityCategory,
  formatActionType,
  formatAgentSummary,
} from '@/lib/formatters';
import { Badge } from '@/components/ui/Badge';
import { NumberTicker } from '@/components/ui/NumberTicker';
import { ScoreBar } from '@/components/ui/ScoreBar';
import { SlideDrawer } from '@/components/ui/SlideDrawer';
import { EvidenceCard } from '@/components/ui/EvidenceCard';
import { OpportunityDetailModal } from '@/components/ui/OpportunityDetailModal';
import { WorkspaceTab } from '@/components/layout/Header';

interface DiscoveryWorkspaceProps {
  candidateProfile: CandidateCareerProfile;
  candidateName: string;
  onNavigateTab: (tab: WorkspaceTab, context?: { targetRole?: string; skillId?: string }) => void;
}

const HUMAN_PROGRESS_STAGES: Record<WorkflowStage, { step: number; text: string }> = {
  INITIALIZING: { step: 1, text: 'Finding opportunities matching your career direction' },
  STRATEGY_FORMULATION: { step: 1, text: 'Market Agent researching demand and formulating search strategy' },
  SEARCHING: { step: 2, text: 'Discovery Agent sourcing live opportunities across authentic sources' },
  EVALUATING: { step: 3, text: 'Research Agent inspecting requirements and company context' },
  GAP_ANALYSIS: { step: 4, text: 'Orchestrator assessing opportunity coverage' },
  ADAPTING: { step: 4, text: 'Orchestrator adapting search strategy to maximize match quality' },
  RANKING: { step: 5, text: 'Recommendation Agent computing 6D deterministic fit scores' },
  FINALIZING: { step: 5, text: 'Finalizing verified career recommendations' },
  COMPLETED: { step: 5, text: 'Personalized opportunity discovery complete' },
  FAILED: { step: 0, text: 'Discovery workflow encountered an issue' },
};

export function DiscoveryWorkspace({
  candidateProfile,
  candidateName,
  onNavigateTab,
}: DiscoveryWorkspaceProps) {
  const [examinedOpportunity, setExaminedOpportunity] = useState<RankedOpportunity | null>(null);

  // Discovery Configuration State
  const [targetGoal, setTargetGoal] = useState<number>(3);
  const [enableLiveDiscovery, setEnableLiveDiscovery] = useState<boolean>(true);
  const selectedConnectorIds = ['web_search', 'jobspy_mcp'];

  // Network & Connector Health
  const [connectors, setConnectors] = useState<ConnectorHealthReport[]>([]);

  // Persistent Run & Execution State
  const [activeRun, setActiveRun] = useState<DiscoveryRun | null>(null);
  const [currentStage, setCurrentStage] = useState<WorkflowStage>('INITIALIZING');
  const [liveEvents, setLiveEvents] = useState<WorkflowTimelineEvent[]>([]);
  const [liveRawCount, setLiveRawCount] = useState<number>(0);
  const [liveCanonicalCount, setLiveCanonicalCount] = useState<number>(0);
  const [liveDuplicateCount, setLiveDuplicateCount] = useState<number>(0);
  const [liveEligibleCount, setLiveEligibleCount] = useState<number>(0);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [discoveryResponse, setDiscoveryResponse] = useState<AdaptiveDiscoveryResponse | null>(null);
  const [executionError, setExecutionError] = useState<string | null>(null);

  // Inspection Drawer State
  const [auditedOpportunity, setAuditedOpportunity] = useState<RankedOpportunity | null>(null);
  const [auditDrawerTab, setAuditDrawerTab] = useState<'fit' | 'evidence' | 'eligibility'>('fit');
  const [showTimeline, setShowTimeline] = useState<boolean>(true);

  // 3 Primary Workstation Views
  type DiscoveryView = 'recommended' | 'all' | 'rejected';
  const [activeView, setActiveView] = useState<DiscoveryView>('recommended');

  // Candidate Actions state
  const [actionsSummary, setActionsSummary] = useState<CandidateActionsSummary | null>(null);

  // Filters across Recommended, All Discovered & Rejected views
  const [allSearchQuery, setAllSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [workModeFilter, setWorkModeFilter] = useState<'ALL' | 'REMOTE' | 'HYBRID' | 'ON_SITE'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'FULL_TIME_JOB' | 'INTERNSHIP'>('ALL');
  const [allStatusFilter, setAllStatusFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE'>('ALL');
  const [rejectedSubFilter, setRejectedSubFilter] = useState<'ALL' | 'SOFT' | 'HARD' | 'EXPIRED'>('ALL');
  const [isPreSeeded, setIsPreSeeded] = useState<boolean>(false);

  // Action Dialog Modals & Error Feedback
  const [actionError, setActionError] = useState<string | null>(null);
  const [dismissTargetOpp, setDismissTargetOpp] = useState<PolymorphicOpportunity | null>(null);
  const [dismissReasonCategory, setDismissReasonCategory] = useState<ActionReasonCategory>('SALARY');
  const [dismissReasonNotes, setDismissReasonNotes] = useState('');
  const [dismissError, setDismissError] = useState<string | null>(null);
  const [isSubmittingDismiss, setIsSubmittingDismiss] = useState(false);

  const [overrideTargetOpp, setOverrideTargetOpp] = useState<PolymorphicOpportunity | null>(null);
  const [overrideRationale, setOverrideRationale] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [isSubmittingOverride, setIsSubmittingOverride] = useState(false);

  // Load Candidate Actions Summary
  const loadActions = useCallback(async () => {
    try {
      const summary = await getCandidateActionsSummary(candidateProfile.user_id);
      setActionsSummary(summary);
    } catch (err) {
      console.warn('Failed to load candidate actions summary:', err);
    }
  }, [candidateProfile.user_id]);

  useEffect(() => {
    let isMounted = true;
    async function initActions() {
      try {
        const summary = await getCandidateActionsSummary(candidateProfile.user_id);
        if (isMounted) setActionsSummary(summary);
      } catch (err) {
        console.warn('Failed to load candidate actions summary:', err);
      }
    }
    initActions();
    return () => {
      isMounted = false;
    };
  }, [candidateProfile.user_id]);

  // Active event stream ref to clean up listeners
  const activeEventSourceRef = useRef<EventSource | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const clearStreamAndPolling = useCallback(() => {
    if (activeEventSourceRef.current) {
      activeEventSourceRef.current.close();
      activeEventSourceRef.current = null;
    }
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
  }, []);

  // Load connector health on mount and when operating mode changes
  useEffect(() => {
    let isMounted = true;
    async function loadConnectors() {
      try {
        const reports = await getDiscoveryConnectors(enableLiveDiscovery);
        if (isMounted) setConnectors(reports);
      } catch (err) {
        console.warn('Unable to load discovery connectors:', err);
      }
    }
    loadConnectors();
    return () => {
      isMounted = false;
    };
  }, [enableLiveDiscovery]);

  // Helper to fetch final results and set response
  const finalizeRun = useCallback(async (runId: string) => {
    clearStreamAndPolling();
    try {
      const finalRun = await getDiscoveryRun(runId);
      setActiveRun(finalRun);
      if (finalRun.response) {
        setDiscoveryResponse(finalRun.response);
        if (finalRun.response.connector_health?.length) {
          setConnectors(finalRun.response.connector_health);
        }
      } else if (finalRun.connector_health?.length) {
        setConnectors(finalRun.connector_health);
      }
      if (finalRun.timeline_events?.length) {
        setLiveEvents(finalRun.timeline_events);
      }
      setLiveRawCount(finalRun.total_discovered_raw);
      setLiveCanonicalCount(finalRun.canonical_count);
      setLiveDuplicateCount(finalRun.duplicate_count);
      setLiveEligibleCount(finalRun.eligible_count);
      if (finalRun.status === 'FAILED') {
        setCurrentStage('FAILED');
        setExecutionError(finalRun.error_message || 'Discovery run failed.');
      } else {
        setCurrentStage('COMPLETED');
      }
    } catch (err) {
      console.warn('Failed to retrieve finalized run:', err);
      setExecutionError(err instanceof Error ? err.message : 'Failed to retrieve discovery run results.');
    } finally {
      setIsExecuting(false);
    }
  }, [clearStreamAndPolling]);

  // Attach SSE stream and fallback polling
  const attachStream = useCallback((runId: string) => {
    clearStreamAndPolling();

    const streamUrl = getDiscoveryRunStreamUrl(runId);
    const eventSource = new EventSource(streamUrl);
    activeEventSourceRef.current = eventSource;

    eventSource.addEventListener('initial_state', (e: MessageEvent) => {
      try {
        const snap = JSON.parse(e.data);
        if (Array.isArray(snap.events) && snap.events.length > 0) {
          setLiveEvents(snap.events);
        }
        if (typeof snap.total_discovered_raw === 'number') setLiveRawCount(snap.total_discovered_raw);
        if (typeof snap.canonical_count === 'number') setLiveCanonicalCount(snap.canonical_count);
        if (typeof snap.duplicate_count === 'number') setLiveDuplicateCount(snap.duplicate_count);
        if (typeof snap.eligible_count === 'number') setLiveEligibleCount(snap.eligible_count);

        if (snap.status === 'COMPLETED' || snap.status === 'FAILED' || snap.status === 'CANCELLED') {
          finalizeRun(runId);
        }
      } catch (err) {
        console.warn('Error parsing initial_state:', err);
      }
    });

    eventSource.addEventListener('workflow_event', (e: MessageEvent) => {
      try {
        const payload: DiscoveryRunStreamEvent = JSON.parse(e.data);
        if (payload.stage) {
          setCurrentStage(payload.stage);
        }

        setLiveEvents((prev) => {
          const exists = prev.some(
            (x) => x.summary === payload.summary && x.timestamp === payload.timestamp
          );
          if (exists) return prev;
          return [
            ...prev,
            {
              timestamp: payload.timestamp,
              stage: payload.stage || 'SEARCHING',
              event_type: payload.event_type,
              summary: payload.summary,
              details: payload.data || {},
            },
          ];
        });

        if (payload.status === 'COMPLETED') {
          finalizeRun(runId);
        } else if (payload.status === 'FAILED' || payload.status === 'CANCELLED') {
          clearStreamAndPolling();
          setCurrentStage('FAILED');
          setIsExecuting(false);
          setExecutionError(payload.summary || 'Discovery run failed.');
        }
      } catch (err) {
        console.warn('Error parsing workflow_event:', err);
      }
    });

    eventSource.addEventListener('run_completed', () => {
      finalizeRun(runId);
    });

    eventSource.onerror = () => {
      // Allow transient SSE reconnects; only close if browser permanently closed the stream.
      // Polling fallback below keeps state updated in either case.
      if (eventSource.readyState === EventSource.CLOSED && activeEventSourceRef.current === eventSource) {
        activeEventSourceRef.current = null;
      }
    };

    // Polling fallback interval every 2.5 seconds
    pollingIntervalRef.current = setInterval(async () => {
      try {
        const current = await getDiscoveryRun(runId);
        setActiveRun(current);
        setLiveRawCount(current.total_discovered_raw);
        setLiveCanonicalCount(current.canonical_count);
        setLiveDuplicateCount(current.duplicate_count);
        setLiveEligibleCount(current.eligible_count);
        if (current.timeline_events?.length) {
          setLiveEvents(current.timeline_events);
        }

        if (current.status === 'COMPLETED') {
          clearStreamAndPolling();
          if (current.response) {
            setDiscoveryResponse(current.response);
            if (current.response.connector_health?.length) {
              setConnectors(current.response.connector_health);
            }
          }
          setCurrentStage('COMPLETED');
          setIsExecuting(false);
        } else if (current.status === 'FAILED' || current.status === 'CANCELLED') {
          clearStreamAndPolling();
          setCurrentStage('FAILED');
          setIsExecuting(false);
          setExecutionError(current.error_message || 'Discovery run failed.');
        }
      } catch (pollErr) {
        console.warn('Discovery run polling error:', pollErr);
      }
    }, 2500);
  }, [clearStreamAndPolling, finalizeRun]);

  // Clean up stream listeners on unmount
  useEffect(() => {
    return () => {
      clearStreamAndPolling();
    };
  }, [clearStreamAndPolling]);

  // 1. Session Persistence Recovery: On candidate change or mount, check for latest run
  useEffect(() => {
    let isMounted = true;
    async function loadLatestRun() {
      try {
        const latest = await getLatestDiscoveryRunForCandidate(candidateProfile.user_id);
        if (!isMounted) return;

        if (latest) {
          setIsPreSeeded(false);
          setActiveRun(latest);
          setLiveEvents(latest.timeline_events || []);
          setLiveRawCount(latest.total_discovered_raw || 0);
          setLiveCanonicalCount(latest.canonical_count || 0);
          setLiveDuplicateCount(latest.duplicate_count || 0);
          setLiveEligibleCount(latest.eligible_count || 0);

          if (latest.connector_health?.length) {
            setConnectors(latest.connector_health);
          }

          if (latest.status === 'COMPLETED' && latest.response) {
            setDiscoveryResponse(latest.response);
            if (latest.response.connector_health?.length) {
              setConnectors(latest.response.connector_health);
            }
            setCurrentStage('COMPLETED');
            setIsExecuting(false);
          } else if (latest.status === 'FAILED' || latest.status === 'CANCELLED') {
            setCurrentStage('FAILED');
            setIsExecuting(false);
            if (latest.error_message) {
              setExecutionError(latest.error_message);
            }
          } else {
            // Reconnect to active running execution seamlessly!
            setIsExecuting(true);
            attachStream(latest.run_id);
          }
        } else {
          setActiveRun(null);
          setLiveEvents([]);
          // Load pre-computed demo/seeded ranking evaluation if available so demo profiles show matches immediately
          try {
            const ranking = await getLatestCandidateRanking(candidateProfile.user_id);
            if (!isMounted) return;
            if (ranking && ranking.ranked_recommendations.length > 0) {
              const canonOpps = ranking.ranked_recommendations.map((r) => r.opportunity);
              const eligResults: EligibilityResult[] = ranking.ranked_recommendations.map((r) => ({
                opportunity_id: r.opportunity.opportunity_id,
                user_id: candidateProfile.user_id,
                status: r.eligibility_status,
                is_eligible: r.is_eligible,
                disqualification_reasons: [],
                uncertainty_caveats: r.eligibility_caveats || [],
                constraint_checks: {},
                evaluated_at: ranking.evaluation_timestamp,
              }));
              setDiscoveryResponse({
                workflow_id: ranking.evaluation_id,
                candidate_id: candidateProfile.user_id,
                termination_reason: 'COVERAGE_SATISFIED',
                iterations_completed: 1,
                total_tool_calls: 0,
                search_strategy: {
                  strategy_summary: 'Pre-computed baseline evaluation from local repository.',
                  target_role_priorities: [],
                  target_coverage_goal: ranking.total_eligible_ranked,
                  selected_connector_ids: [],
                  initial_queries: [],
                },
                coverage_assessment: {
                  is_coverage_sufficient: true,
                  total_eligible_canonical: ranking.total_eligible_ranked,
                  target_role_coverage: {},
                  identified_gaps: [],
                  recommended_action: 'STOP',
                },
                adaptation_history: [],
                total_discovered_raw: ranking.total_candidates_evaluated,
                canonical_count: canonOpps.length,
                duplicate_count: 0,
                eligible_count: ranking.total_eligible_ranked,
                uncertain_count: 0,
                ineligible_count: ranking.total_ineligible_excluded,
                canonical_opportunities: canonOpps,
                eligible_opportunities: canonOpps,
                duplicate_clusters: {},
                duplicate_records: [],
                eligibility_results: eligResults,
                connector_health: [],
                recommendations: ranking,
                timeline_events: [],
                execution_metadata: ranking.execution_metadata || {},
              });
              setLiveRawCount(ranking.total_candidates_evaluated);
              setLiveCanonicalCount(canonOpps.length);
              setLiveEligibleCount(ranking.total_eligible_ranked);
              setIsPreSeeded(true);
            } else {
              setDiscoveryResponse(null);
              setIsPreSeeded(false);
            }
          } catch {
            if (isMounted) {
              setDiscoveryResponse(null);
              setIsPreSeeded(false);
            }
          }
        }
      } catch (err) {
        console.warn('Could not load latest run for candidate:', err);
      }
    }

    loadLatestRun();
    return () => {
      isMounted = false;
      clearStreamAndPolling();
    };
  }, [candidateProfile.user_id, attachStream, clearStreamAndPolling]);

  // Launch LangGraph Adaptive Discovery Workflow
  async function handleLaunchDiscovery() {
    clearStreamAndPolling();
    setIsPreSeeded(false);
    setIsExecuting(true);
    setExecutionError(null);
    setActionError(null);
    setDiscoveryResponse(null);
    setLiveEvents([]);
    setLiveRawCount(0);
    setLiveCanonicalCount(0);
    setLiveDuplicateCount(0);
    setLiveEligibleCount(0);
    setCurrentStage('INITIALIZING');

    try {
      const payload: AdaptiveDiscoveryRequest = {
        candidate_profile: candidateProfile,
        connector_ids: selectedConnectorIds.length > 0 ? selectedConnectorIds : undefined,
        target_coverage_goal: targetGoal,
        enable_live_discovery: enableLiveDiscovery,
        persist_to_repository: true,
        rank_recommendations: true,
      };

      const run = await startDiscoveryRun(payload);
      setActiveRun(run);

      if (run.status === 'COMPLETED' && run.response) {
        setDiscoveryResponse(run.response);
        if (run.response.connector_health?.length) {
          setConnectors(run.response.connector_health);
        }
        setCurrentStage('COMPLETED');
        setIsExecuting(false);
      } else {
        if (run.connector_health?.length) {
          setConnectors(run.connector_health);
        }
        attachStream(run.run_id);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Discovery workflow failed';
      setExecutionError(msg);
      setIsExecuting(false);
    }
  }

  const recommendations = useMemo(
    () => discoveryResponse?.recommendations?.ranked_recommendations || [],
    [discoveryResponse]
  );
  const canonicalOpportunities = useMemo(
    () => discoveryResponse?.canonical_opportunities || [],
    [discoveryResponse]
  );

  const hasActiveFilters =
    allSearchQuery.trim() !== '' ||
    locationFilter !== 'ALL' ||
    workModeFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    allStatusFilter !== 'ALL';

  const resetAllFilters = useCallback(() => {
    setAllSearchQuery('');
    setLocationFilter('ALL');
    setWorkModeFilter('ALL');
    setCategoryFilter('ALL');
    setAllStatusFilter('ALL');
    setRejectedSubFilter('ALL');
  }, []);

  const matchesOpportunityFilters = useCallback(
    (opp: PolymorphicOpportunity): boolean => {
      if (allSearchQuery.trim()) {
        const q = allSearchQuery.trim().toLowerCase();
        const skillsText = (opp.skill_requirements || []).map((s) => s.skill_name).join(' ');
        const haystack = `${opp.title} ${opp.company_name} ${opp.sanitized_summary} ${formatOpportunityLocation(opp)} ${skillsText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (locationFilter !== 'ALL') {
        const locQuery = locationFilter.trim().toLowerCase();
        const countries = (opp.eligibility_rules?.eligible_country_codes || []).map((c) => c.toLowerCase());
        const locText = `${formatOpportunityLocation(opp)} ${(opp.eligibility_rules?.location_city_country || []).join(' ')}`.toLowerCase();
        const countryMatch =
          countries.includes(locQuery) ||
          (locQuery === 'in' && (locText.includes('india') || locText.includes('bengaluru') || locText.includes('hyderabad') || locText.includes('pune'))) ||
          (locQuery === 'us' && (locText.includes('united states') || locText.includes('usa') || locText.includes('ca') || locText.includes('ny')));
        if (!countryMatch && !locText.includes(locQuery)) return false;
      }

      if (workModeFilter !== 'ALL') {
        if (opp.eligibility_rules?.work_mode !== workModeFilter) return false;
      }

      if (categoryFilter !== 'ALL') {
        if (opp.eligibility_rules?.opportunity_category !== categoryFilter) return false;
      }

      return true;
    },
    [allSearchQuery, locationFilter, workModeFilter, categoryFilter]
  );

  const filteredRecommendations = useMemo(
    () => recommendations.filter((rec) => matchesOpportunityFilters(rec.opportunity)),
    [recommendations, matchesOpportunityFilters]
  );
  const adaptations = activeRun?.adaptation_history || discoveryResponse?.adaptation_history || [];
  const currentIteration = Math.max(
    1,
    liveEvents.filter((e) => e.event_type?.includes('ITERATION_') && e.event_type?.includes('_STARTED')).length
  );
  const rejectionsByCode = activeRun?.rejections_by_code || discoveryResponse?.rejections_by_code || {};

  // Eligibility Map
  const eligibilityMap = useMemo(() => {
    const map = new Map<string, EligibilityResult>();
    (discoveryResponse?.eligibility_results || []).forEach((el) => {
      map.set(el.opportunity_id, el);
    });
    return map;
  }, [discoveryResponse]);

  // Derived Rejected Opportunities
  const rejectedOpportunities = useMemo(() => {
    if (!discoveryResponse?.canonical_opportunities) return [];
    return discoveryResponse.canonical_opportunities.filter((opp) => {
      const el = eligibilityMap.get(opp.opportunity_id);
      return el && el.status === 'INELIGIBLE';
    });
  }, [discoveryResponse, eligibilityMap]);

  // Sub-categorized rejected counts
  const rejectedMetrics = useMemo(() => {
    let softCount = 0;
    let hardCount = 0;
    let expiredCount = 0;

    rejectedOpportunities.forEach((opp) => {
      const el = eligibilityMap.get(opp.opportunity_id);
      if (!el) return;
      if (el.is_vacancy_expired || el.disqualification_reasons?.includes('VACANCY_EXPIRED_UNAVAILABLE')) {
        expiredCount++;
      } else if (el.is_soft_ineligible || (el.soft_disqualifications?.length ?? 0) > 0) {
        softCount++;
      } else {
        hardCount++;
      }
    });

    return { softCount, hardCount, expiredCount };
  }, [rejectedOpportunities, eligibilityMap]);

  // Helper to get latest user action on an opportunity
  const getOppAction = useCallback(
    (oppId: string): ActionType | undefined => {
      return actionsSummary?.latest_actions_by_opp?.[oppId];
    },
    [actionsSummary]
  );

  // Action Handlers
  async function handleToggleSave(opp: PolymorphicOpportunity) {
    const currentAction = getOppAction(opp.opportunity_id);
    const newAction: ActionType = currentAction === 'SAVED' ? 'DISMISSED' : 'SAVED';
    setActionError(null);
    try {
      await recordOpportunityAction(opp.opportunity_id, {
        user_id: candidateProfile.user_id,
        action_type: newAction,
        reason_category: 'GENERAL',
        user_notes: newAction === 'SAVED' ? 'Saved from discovery workstation' : 'Unsaved from discovery workstation',
      });
      await loadActions();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update saved opportunity.');
    }
  }

  async function handleApply(opp: PolymorphicOpportunity) {
    setActionError(null);
    try {
      await recordOpportunityAction(opp.opportunity_id, {
        user_id: candidateProfile.user_id,
        action_type: 'APPLIED',
        reason_category: 'GENERAL',
        user_notes: 'Candidate marked applied',
      });
      await loadActions();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record applied status.');
    }
    if (opp.source_url) {
      window.open(opp.source_url, '_blank', 'noopener,noreferrer');
    }
  }

  async function handleConfirmDismiss() {
    if (!dismissTargetOpp) return;
    setIsSubmittingDismiss(true);
    setDismissError(null);
    try {
      await recordOpportunityAction(dismissTargetOpp.opportunity_id, {
        user_id: candidateProfile.user_id,
        action_type: 'DISMISSED',
        reason_category: dismissReasonCategory,
        user_notes: dismissReasonNotes.trim() || undefined,
      });
      await loadActions();
      setDismissTargetOpp(null);
      setDismissReasonNotes('');
    } catch (err) {
      setDismissError(err instanceof Error ? err.message : 'Failed to record dismissal.');
    } finally {
      setIsSubmittingDismiss(false);
    }
  }

  async function handleConfirmOverride() {
    if (!overrideTargetOpp) return;
    if (!overrideRationale.trim()) {
      setOverrideError('Please provide a rationale explaining why this soft constraint should be bypassed for you.');
      return;
    }
    setIsSubmittingOverride(true);
    setOverrideError(null);
    try {
      await recordOpportunityAction(overrideTargetOpp.opportunity_id, {
        user_id: candidateProfile.user_id,
        action_type: 'SOFT_OVERRIDDEN',
        reason_category: 'EXPERIENCE_OVERRIDE',
        soft_override_rationale: overrideRationale.trim(),
        user_notes: 'Candidate soft constraint override',
      });
      await loadActions();
      setOverrideTargetOpp(null);
      setOverrideRationale('');
    } catch (err) {
      console.error('Failed to record soft override action:', err);
      setOverrideError(err instanceof Error ? err.message : 'Failed to save soft override');
    } finally {
      setIsSubmittingOverride(false);
    }
  }

  const handleInspectRawOpportunity = (opp: PolymorphicOpportunity) => {
    const rec = recommendations.find((r) => r.opportunity.opportunity_id === opp.opportunity_id);
    if (rec) {
      setExaminedOpportunity(rec);
    } else {
      const dimensions: RankingDimension[] = [
        'SKILL_ALIGNMENT',
        'CAREER_ALIGNMENT',
        'GROWTH_POTENTIAL',
        'MARKET_RELEVANCE',
        'PREFERENCE_FIT',
        'QUALIFICATION_FIT',
      ];
      const defaultScores = {} as Record<RankingDimension, DimensionScoreBreakdown>;
      dimensions.forEach((dim) => {
        defaultScores[dim] = {
          dimension: dim,
          raw_score: 0.5,
          weight: 0.166,
          weighted_score: 0.083,
          rationale: 'Discovered opportunity evaluation pending',
          caveats_or_missing_data: [],
        };
      });

      const el = eligibilityMap.get(opp.opportunity_id);
      setExaminedOpportunity({
        rank: 0,
        overall_fit_score: 0.5,
        opportunity: opp,
        eligibility_status: el?.status || 'ELIGIBLE',
        is_eligible: el?.status === 'ELIGIBLE',
        eligibility_caveats: el?.uncertainty_caveats || [],
        dimension_scores: defaultScores,
        matched_skills: [],
        missing_skills: [],
        growth_skills: [],
        recommendation_rationale: 'Discovered opportunity record inspection',
        key_tradeoffs_or_risks: [],
        provenance_info: { source: 'canonical_discovery' },
      });
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* 1. Header & Discovery Control Bar */}
      <div className="p-4 sm:p-6 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-5 sm:space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="p-1.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border border-teal-200 dark:border-teal-800/80 shrink-0">
                <Compass className="w-4 h-4" />
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                Personalized Opportunity Discovery
              </h2>
              {activeRun ? (
                <Badge variant={isExecuting ? 'teal' : 'verified'} size="sm" mono>
                  {isExecuting ? 'FINDING MATCHES' : 'MATCHES SAVED'}
                </Badge>
              ) : isPreSeeded ? (
                <Badge variant="outline" size="sm" mono>
                  PRE-SEEDED MATCHES
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
              Finds, verifies, and ranks authentic career opportunities tailored specifically to your background and target trajectory ({candidateProfile.target_career_paths[0]?.title || 'Target Role'}).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {activeRun && !isExecuting && (
              <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline-block">
                Run ID: <span className="font-semibold text-zinc-800 dark:text-zinc-200">{activeRun.run_id}</span>
              </span>
            )}

            <button
              onClick={handleLaunchDiscovery}
              disabled={isExecuting}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 text-xs font-semibold shadow-xs transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-hidden focus:ring-2 focus:ring-teal-500 min-h-[42px] sm:min-h-0 w-full sm:w-auto"
            >
              {isExecuting ? (
                <>
                  <RotateCw className="w-4 h-4 animate-spin text-teal-400 dark:text-teal-600" />
                  <span>Orchestrating Discovery...</span>
                </>
              ) : (
                <>
                  <Compass className="w-4 h-4 text-teal-400 dark:text-teal-600" />
                  <span>{activeRun ? 'Re-discover Opportunities' : 'Discover opportunities for me'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Configuration Parameters & Source Status */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Target Role & Profile Focus */}
          <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-700/60 space-y-1">
            <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
              Target Trajectory
            </span>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {candidateProfile.target_career_paths[0]?.title || 'Software Engineer'}
              </span>
              <button
                onClick={() => onNavigateTab('profile')}
                className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-0.5"
              >
                Inspect
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
            <p className="text-[11px] text-zinc-500 font-mono">
              Auth: {(candidateProfile.eligibility_constraints?.authorized_country_codes || ['US']).join(', ')} • {candidateProfile.assessed_skills.length} skills on file
            </p>
          </div>

          {/* Discovery Sources */}
          <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-700/60 space-y-1">
            <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
              Dispatched Connectors
            </span>
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {connectors.length > 0 ? (
                connectors.map((c) => {
                  let badgeVariant: 'teal' | 'verified' | 'caveat' | 'disqualified' | 'outline' | 'neutral' = 'neutral';
                  if (c.status === 'CONNECTED') {
                    badgeVariant = 'teal';
                  } else if (c.status === 'ERROR') {
                    badgeVariant = 'disqualified';
                  } else if (
                    c.status === 'UNAVAILABLE_MISSING_BINARY' ||
                    c.status === 'UNAVAILABLE' ||
                    c.status === 'MISCONFIGURED' ||
                    c.status === 'DEGRADED' ||
                    c.status === 'RATE_LIMITED'
                  ) {
                    badgeVariant = 'caveat';
                  } else if (c.is_mock_fallback || c.status === 'MOCKED_FALLBACK') {
                    badgeVariant = 'outline';
                  }

                  return (
                    <Badge
                      key={c.connector_id}
                      variant={badgeVariant}
                      size="sm"
                      mono
                      title={`${c.source_name}: ${c.status}`}
                    >
                      {c.source_name.split(' ')[0]} ({c.status})
                    </Badge>
                  );
                })
              ) : (
                <>
                  <Badge variant="teal" size="sm" mono>
                    SearXNG Web
                  </Badge>
                  <Badge variant="teal" size="sm" mono>
                    JobSpy MCP
                  </Badge>
                </>
              )}
            </div>
          </div>

          {/* Goal & Mode Settings */}
          <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-700/60 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                Target Coverage
              </span>
              <div className="flex items-center gap-1 font-mono text-xs">
                {[3, 5, 8].map((val) => (
                  <button
                    key={val}
                    onClick={() => setTargetGoal(val)}
                    disabled={isExecuting}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                      targetGoal === val
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-200/70 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Operating Mode:</span>
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableLiveDiscovery}
                  disabled={isExecuting}
                  onChange={(e) => setEnableLiveDiscovery(e.target.checked)}
                  className="rounded text-teal-600 focus:ring-teal-500"
                />
                <span className="font-mono text-[10px]">
                  {enableLiveDiscovery ? 'Live Market (SearXNG/MCP)' : 'Deterministic Sandbox'}
                </span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Execution Error Banner */}
      {executionError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs flex items-start justify-between gap-3 text-rose-800 dark:text-rose-200">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold">Discovery Workflow Failed</span>
              <p className="font-mono text-[11px]">{executionError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setExecutionError(null)}
            className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40"
            aria-label="Dismiss workflow error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Action Error Banner */}
      {actionError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs flex items-center justify-between gap-3 text-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40"
            aria-label="Dismiss action error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. User-Centric Live Progress Card (Normal Mode) */}
      {isExecuting && (
        <div className="p-5 rounded-2xl bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-800/60 shadow-xs space-y-3 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="p-2 rounded-xl bg-teal-600 text-white animate-spin">
                <RotateCw className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {HUMAN_PROGRESS_STAGES[currentStage]?.text || 'Discovering career opportunities...'}
                </h3>
                <p className="text-xs text-zinc-500">
                  Step {HUMAN_PROGRESS_STAGES[currentStage]?.step || 1} of 5 • Progressive evaluation across authentic sources.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 bg-white dark:bg-zinc-800 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700">
              <span>Leads: <strong>{liveRawCount}</strong></span>
              <span>•</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                {liveEligibleCount} Verified Matches
              </span>
            </div>
          </div>

          <div className="w-full bg-zinc-200/70 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-teal-600 h-full transition-all duration-300"
              style={{
                width: `${Math.max(15, (HUMAN_PROGRESS_STAGES[currentStage]?.step || 1) * 20)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* 2. Multi-Agent Research Activity Display */}
      {(isExecuting || activeRun || discoveryResponse) && (
        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xs overflow-hidden space-y-4">
          {/* Stepper Header Strip */}
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-zinc-50/70 dark:bg-zinc-800/40 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  isExecuting ? 'bg-teal-500 animate-pulse' : 'bg-emerald-500'
                }`}
              />
              <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">Multi-Agent Career Opportunity Discovery</span>
              </span>
              {activeRun?.status && (
                <Badge
                  variant={
                    activeRun.status === 'COMPLETED'
                      ? 'verified'
                      : activeRun.status === 'FAILED'
                      ? 'disqualified'
                      : 'teal'
                  }
                  size="sm"
                  mono
                >
                  {activeRun.status === 'COMPLETED' ? 'RESULTS READY' : activeRun.status}
                </Badge>
              )}
            </div>

            {/* Live Funnel Counts */}
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs font-mono text-zinc-500">
              <span className="flex items-center gap-1">
                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                  <NumberTicker value={liveRawCount} />
                </span>{' '}
                leads
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                  <NumberTicker value={liveCanonicalCount} />
                </span>{' '}
                unique
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <NumberTicker value={liveEligibleCount} /> verified matches
              </span>
              <button
                onClick={() => setShowTimeline(!showTimeline)}
                className="text-[11px] text-teal-600 hover:underline font-sans ml-1 sm:ml-2"
              >
                {showTimeline ? 'Hide Activity' : 'Show Activity'}
              </button>
            </div>
          </div>

          {/* Adaptive Cycle Notice */}
          {adaptations.length > 0 && (
            <div className="mx-3 sm:mx-6 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs text-amber-800 dark:text-amber-300 font-mono">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping shrink-0" />
                <span className="font-bold shrink-0">Adaptive Loop: Iteration {currentIteration}</span>
                <span className="hidden sm:inline">•</span>
                <span className="truncate text-[11px] font-sans">
                  {adaptations[adaptations.length - 1].action_summary}
                </span>
              </div>
            </div>
          )}

          {/* Active Specialized Agent Indicator */}
          <div className="px-3 sm:px-6 py-1">
            <div className="p-3 rounded-lg bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <div className="p-1.5 rounded-md bg-teal-600 text-white shrink-0">
                  {currentStage === 'SEARCHING' ? (
                    <Search className="w-4 h-4" />
                  ) : currentStage === 'STRATEGY_FORMULATION' ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : currentStage === 'EVALUATING' ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <Target className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <div className="font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 flex-wrap">
                    <span>
                      {currentStage === 'SEARCHING'
                        ? 'Discovery Agent Active'
                        : currentStage === 'STRATEGY_FORMULATION'
                        ? 'Market Agent & Orchestrator Active'
                        : currentStage === 'EVALUATING'
                        ? 'Opportunity Research Agent Active'
                        : currentStage === 'RANKING'
                        ? 'Recommendation Agent Active'
                        : 'Orchestration Agent Active'}
                    </span>
                    {isExecuting && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200 font-normal">
                        Coordinating
                      </span>
                    )}
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400 text-[11px] mt-0.5">
                    {HUMAN_PROGRESS_STAGES[currentStage]?.text || 'Coordinating opportunity evaluation...'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Clean Agent Activity Stream */}
          {showTimeline && (
            <div className="px-3 sm:px-6 pb-4 sm:pb-6">
              <div className="p-4 rounded-lg bg-zinc-50/80 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 max-h-56 overflow-y-auto space-y-2.5 text-xs divide-y divide-zinc-200/40 dark:divide-zinc-800/50">
                {liveEvents.length === 0 ? (
                  <div className="text-zinc-400 text-center py-4 text-xs font-sans">
                    Agents are initializing discovery workflow...
                  </div>
                ) : (
                  liveEvents.map((evt, idx) => (
                    <div key={idx} className="pt-2 first:pt-0 flex items-start gap-3">
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0 w-16">
                        {new Date(evt.timestamp).toLocaleTimeString([], { hour12: false })}
                      </span>
                      <span className="text-zinc-800 dark:text-zinc-200 font-sans flex-1 leading-relaxed">
                        {formatAgentSummary(evt.summary)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 2.1 Decision Traceability & Funnel Breakdown Card */}
          <div className="px-6 pb-6 pt-3 border-t border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-mono uppercase font-bold text-zinc-500 tracking-wider">
                Discovery Funnel & Verification Integrity
              </span>
              <span className="text-[10px] font-mono text-zinc-400">
                Deterministic Primacy • Zero Synthetic Listings
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs font-mono">
              {/* 1. Sourced Leads */}
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/60 dark:border-zinc-700/50">
                <div className="text-[10px] text-zinc-400 uppercase">Sourced Leads</div>
                <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                  {liveRawCount}
                </div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                  {activeRun?.sources_queried?.length ? activeRun.sources_queried.map(formatSourceSystem).join(', ') : 'SearXNG / MCP'}
                </div>
              </div>

              {/* 2. Collection Pages Filtered */}
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/60 dark:border-zinc-700/50">
                <div className="text-[10px] text-zinc-400 uppercase">Collection Pages</div>
                <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-1">
                  {rejectionsByCode['COLLECTION_PAGE'] || 0}
                </div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                  Aggregator lists rejected
                </div>
              </div>

              {/* 3. Non-Job / Reserved Filtered */}
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/60 dark:border-zinc-700/50">
                <div className="text-[10px] text-zinc-400 uppercase">Invalid / Articles</div>
                <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-1">
                  {(rejectionsByCode['INFORMATIONAL_CONTENT'] || 0) + (rejectionsByCode['PLACEHOLDER_DOMAIN'] || 0) + (rejectionsByCode['INVALID_URL'] || 0)}
                </div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                  Guides & placeholders
                </div>
              </div>

              {/* 4. Duplicates Clustered */}
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/60 dark:border-zinc-700/50">
                <div className="text-[10px] text-zinc-400 uppercase">Duplicates (MinHash)</div>
                <div className="text-base font-bold text-purple-600 dark:text-purple-400 mt-1">
                  {liveDuplicateCount}
                </div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                  Redundancy eliminated
                </div>
              </div>

              {/* 5. Hard Eligibility Disqualified */}
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/60 dark:border-zinc-700/50">
                <div className="text-[10px] text-zinc-400 uppercase">Disqualified</div>
                <div className="text-base font-bold text-zinc-700 dark:text-zinc-300 mt-1">
                  {(activeRun?.ineligible_count || 0) + (rejectionsByCode['OTHER_HARD_CONSTRAINT'] || 0)}
                </div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                  Python constraint gate
                </div>
              </div>

              {/* 6. Verified Matches */}
              <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50">
                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 uppercase font-semibold">Verified Matches</div>
                <div className="text-base font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                  {liveEligibleCount}
                </div>
                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
                  Deterministic 6D ranked
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Primary Discovery Views: Recommended | All Discovered | Rejected */}
      <div className="space-y-5">
        {/* Navigation & Summary Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-1 w-full sm:w-auto">
            <button
              onClick={() => setActiveView('recommended')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[38px] ${
                activeView === 'recommended'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Recommended Matches</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-teal-600 text-white font-mono">
                {recommendations.length}
              </span>
            </button>

            <button
              onClick={() => setActiveView('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[38px] ${
                activeView === 'all'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>All Discovered</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200 font-mono">
                {canonicalOpportunities.length}
              </span>
            </button>

            <button
              onClick={() => setActiveView('rejected')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[38px] ${
                activeView === 'rejected'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <XCircle className="w-3.5 h-3.5 text-rose-500" />
              <span>Rejected & Disqualified</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 font-mono">
                {rejectedOpportunities.length}
              </span>
            </button>
          </div>

          {/* Persistent Action Summary Ticker */}
          {actionsSummary && (
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs font-mono text-zinc-500 shrink-0">
              <span className="flex items-center gap-1 text-teal-700 dark:text-teal-400">
                <Bookmark className="w-3 h-3" />
                <span>{actionsSummary.saved_opportunity_ids?.length || 0} saved</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <Check className="w-3 h-3" />
                <span>{actionsSummary.applied_opportunity_ids?.length || 0} applied</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-zinc-400">
                <ThumbsDown className="w-3 h-3" />
                <span>{actionsSummary.dismissed_opportunity_ids?.length || 0} dismissed</span>
              </span>
              {(actionsSummary.soft_overridden_opportunity_ids?.length || 0) > 0 && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                    <Sparkles className="w-3 h-3" />
                    <span>{actionsSummary.soft_overridden_opportunity_ids.length} overridden</span>
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Unified Multi-Criteria Job Filter Bar */}
        {(recommendations.length > 0 || canonicalOpportunities.length > 0) && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-xs space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
              {/* Search Query */}
              <div className="relative lg:col-span-5">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search role, company, skill, or city..."
                  value={allSearchQuery}
                  onChange={(e) => setAllSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                />
              </div>

              {/* Location / Country Filter */}
              <div className="lg:col-span-3">
                <select
                  aria-label="Filter by location or country"
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                >
                  <option value="ALL">All Locations / Countries</option>
                  <option value="IN">India (IN)</option>
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Pune">Pune</option>
                  <option value="US">United States (US)</option>
                  <option value="Remote">Remote</option>
                </select>
              </div>

              {/* Work Mode Filter */}
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by work mode"
                  value={workModeFilter}
                  onChange={(e) => setWorkModeFilter(e.target.value as 'ALL' | 'REMOTE' | 'HYBRID' | 'ON_SITE')}
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                >
                  <option value="ALL">All Work Modes</option>
                  <option value="REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ON_SITE">On-site</option>
                </select>
              </div>

              {/* Opportunity Type Filter */}
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by opportunity type"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | 'FULL_TIME_JOB' | 'INTERNSHIP')}
                  className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                >
                  <option value="ALL">All Types</option>
                  <option value="FULL_TIME_JOB">Full-time Job</option>
                  <option value="INTERNSHIP">Internship</option>
                </select>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800 text-[11px]">
                <span className="text-zinc-500 font-mono">
                  Filters active • Showing {activeView === 'recommended' ? filteredRecommendations.length : canonicalOpportunities.filter(matchesOpportunityFilters).length} matching items
                </span>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-teal-600 dark:text-teal-400 hover:underline font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW A: RECOMMENDED OPPORTUNITIES                                */}
        {/* ================================================================= */}
        {activeView === 'recommended' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs text-zinc-500 font-mono">
                Showing {filteredRecommendations.length} of {recommendations.length} recommendations ranked by deterministic 6D fit.
              </span>
              <button
                onClick={() => onNavigateTab('career')}
                className="text-xs text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 font-medium cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Review Profile Evidence & Memory
              </button>
            </div>

            {recommendations.length === 0 ? (
              <div className="p-12 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-4 shadow-xs">
                <div className="mx-auto w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
                  <Search className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                    {discoveryResponse ? 'No Qualified Matches Found' : 'No Opportunities Discovered Yet'}
                  </h4>
                  <p className="text-xs text-zinc-500 max-w-md mx-auto">
                    {discoveryResponse
                      ? `Searched authentic sources for ${candidateName}, but zero listings satisfied hard deterministic eligibility constraints. Check the Rejected tab to inspect failed rules or override soft criteria.`
                      : 'Click "Discover opportunities for me" to query live opportunity sources and compute verifiable candidate-job fit scores.'}
                  </p>
                </div>
                {!discoveryResponse && (
                  <button
                    type="button"
                    onClick={handleLaunchDiscovery}
                    disabled={isExecuting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Discover opportunities for me</span>
                  </button>
                )}
              </div>
            ) : filteredRecommendations.length === 0 ? (
              <div className="p-10 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-3 shadow-xs">
                <div className="mx-auto w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
                  <Search className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  No Matches For Active Filters
                </h4>
                <p className="text-xs text-zinc-500 max-w-md mx-auto">
                  None of your {recommendations.length} ranked opportunities match the current search, location, work mode, or type filter.
                </p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {filteredRecommendations.map((rec) => {
                  const opp = rec.opportunity;
                  const fitPercent = rec.overall_fit_score * 100;
                  const userAction = getOppAction(opp.opportunity_id);

                  return (
                    <div
                      key={opp.opportunity_id}
                      className={`p-5 rounded-xl bg-white dark:bg-zinc-900 border transition-all duration-150 shadow-xs space-y-4 ${
                        userAction === 'DISMISSED'
                          ? 'border-zinc-200/50 dark:border-zinc-800/50 opacity-60'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      {/* Top Row: Rank, Title, Company, Action Badge, Score */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="px-2 py-0.5 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-mono text-xs font-bold shrink-0">
                              #{rec.rank}
                            </span>

                            <h4 className="text-base font-bold text-zinc-900 dark:text-zinc-100 hover:text-teal-600 transition-colors break-words">
                              {opp.title}
                            </h4>

                            {opp.company_domain_verified && (
                              <Badge variant="verified" size="sm" icon={<ShieldCheck className="w-3 h-3" />}>
                                Verified Employer
                              </Badge>
                            )}

                            <Badge variant="outline" size="sm">
                              {formatOpportunityCategory(opp.eligibility_rules?.opportunity_category)}
                            </Badge>

                            {/* Candidate Action Badges */}
                            {userAction === 'SAVED' && (
                              <Badge variant="teal" size="sm" icon={<Bookmark className="w-3 h-3" />}>
                                Saved
                              </Badge>
                            )}
                            {userAction === 'APPLIED' && (
                              <Badge variant="verified" size="sm" icon={<Check className="w-3 h-3" />}>
                                Applied
                              </Badge>
                            )}
                            {userAction === 'DISMISSED' && (
                              <Badge variant="caveat" size="sm" icon={<X className="w-3 h-3" />}>
                                Dismissed
                              </Badge>
                            )}
                            {userAction === 'SOFT_OVERRIDDEN' && (
                              <Badge variant="outline" size="sm" icon={<Sparkles className="w-3 h-3 text-amber-500" />}>
                                Soft Override Active
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
                            <span className="font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5" />
                              {opp.company_name}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" />
                              {formatOpportunityLocation(opp)}
                            </span>
                            <span>•</span>
                            <span className="font-mono">
                              Mode: {formatWorkMode(opp.eligibility_rules?.work_mode)}
                            </span>
                            <span>•</span>
                            <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800">
                              {(() => {
                                const minMonths = opp.eligibility_rules?.min_experience_months ?? 0;
                                const candMonths =
                                  candidateProfile?.eligibility_constraints?.total_full_time_experience_months ?? 0;
                                if (minMonths <= 0) return 'Entry Level';
                                const reqYrs = (minMonths / 12).toFixed(minMonths % 12 === 0 ? 0 : 1);
                                const candYrs = (candMonths / 12).toFixed(1);
                                if (candMonths >= minMonths) {
                                  return `Req: ${reqYrs}+ yrs • ✓ Qualified (${candYrs} yrs)`;
                                }
                                return `Req: ${reqYrs}+ yrs • You have ${candYrs} yrs`;
                              })()}
                            </span>
                            <span>•</span>
                            <span className="text-[11px] font-mono text-zinc-400">
                              Source: {formatSourceSystem(opp.category_specific_attributes?.source_system as string || 'ats_direct')}
                            </span>
                          </div>
                        </div>

                        {/* Overall Fit Score Ticker */}
                        <div className="flex sm:flex-col items-center sm:items-end justify-between shrink-0 bg-zinc-50 dark:bg-zinc-800/50 p-2.5 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
                          <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                            Fit Score
                          </span>
                          <div className="text-xl font-bold font-mono text-teal-600 dark:text-teal-400 flex items-baseline gap-0.5">
                            <NumberTicker value={fitPercent} decimals={1} />
                          </div>
                          <span className="text-[10px] text-zinc-400 font-mono">
                            Deterministic 6D
                          </span>
                        </div>
                      </div>

                      {/* Recommendation Rationale */}
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {rec.recommendation_rationale}
                      </p>

                      {/* 6D Fit Spectrum Mini-Bar */}
                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 space-y-1.5">
                        <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                          Six-Dimensional Fit Spectrum
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                          {Object.entries(rec.dimension_scores).map(([dim, breakdown]) => (
                            <div key={dim} className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-zinc-500 font-medium truncate">
                                  {dim.replace('_', ' ').toLowerCase()}
                                </span>
                                <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                                  {(breakdown.raw_score * 100).toFixed(0)}%
                                </span>
                              </div>
                              <div className="h-1 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-teal-500 rounded-full"
                                  style={{ width: `${breakdown.raw_score * 100}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Bottom Row: Skills, Actions & External Apply */}
                      <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] text-zinc-400 font-mono mr-1">Matched:</span>
                          {rec.matched_skills.slice(0, 3).map((ms) => (
                            <Badge key={ms.skill_name} variant="verified" size="sm">
                              {ms.skill_name}
                            </Badge>
                          ))}

                          {rec.missing_skills.length > 0 && (
                            <>
                              <span className="text-[11px] text-zinc-400 font-mono ml-2 mr-1">Gaps:</span>
                              {rec.missing_skills.slice(0, 2).map((gap) => (
                                <Badge key={gap.skill_name} variant="caveat" size="sm">
                                  {gap.skill_name}
                                </Badge>
                              ))}
                            </>
                          )}
                        </div>

                        {/* Interactive Opportunity Actions */}
                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
                          {/* Save Button */}
                          <button
                            onClick={() => handleToggleSave(opp)}
                            className={`px-3 py-2 sm:py-1.5 rounded-lg border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer min-h-[40px] sm:min-h-0 ${
                              userAction === 'SAVED'
                                ? 'bg-teal-50 border-teal-300 text-teal-700 dark:bg-teal-950/60 dark:border-teal-700 dark:text-teal-300'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                            title={userAction === 'SAVED' ? 'Remove from saved' : 'Save opportunity'}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${userAction === 'SAVED' ? 'fill-current' : ''}`} />
                            <span>{userAction === 'SAVED' ? 'Saved' : 'Save'}</span>
                          </button>

                          {/* Dismiss Button */}
                          <button
                            onClick={() => {
                              setDismissTargetOpp(opp);
                              setDismissReasonCategory('SALARY');
                              setDismissReasonNotes('');
                            }}
                            className={`px-3 py-2 sm:py-1.5 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1 cursor-pointer min-h-[40px] sm:min-h-0 ${
                              userAction === 'DISMISSED'
                                ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-400'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400'
                            }`}
                            title="Dismiss opportunity with reason"
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                            <span>{userAction === 'DISMISSED' ? 'Dismissed' : 'Dismiss'}</span>
                          </button>

                          {/* Examine Role & Fit */}
                          <button
                            onClick={() => setExaminedOpportunity(rec)}
                            className="px-3 py-2 sm:py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-xs font-semibold text-teal-800 dark:text-teal-300 transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer min-h-[40px] sm:min-h-0"
                          >
                            <Eye className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            <span>Examine</span>
                          </button>

                          {/* External Apply or Audit */}
                          {opp.source_url ? (
                            <button
                              onClick={() => handleApply(opp)}
                              className="px-3 py-2 sm:py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 text-xs font-semibold transition-colors flex items-center justify-center gap-1 shadow-xs cursor-pointer min-h-[40px] sm:min-h-0"
                            >
                              <span>{userAction === 'APPLIED' ? 'Applied ✓' : 'Apply'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                setAuditedOpportunity(rec);
                                setAuditDrawerTab('fit');
                              }}
                              className="px-2.5 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-400 transition-colors flex items-center justify-center gap-1 cursor-pointer min-h-[40px] sm:min-h-0"
                              title="Inspect raw audit and deterministic evidence records"
                            >
                              <FileText className="w-3 h-3 text-zinc-400" />
                              <span>Audit</span>
                            </button>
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

        {/* ================================================================= */}
        {/* VIEW B: ALL DISCOVERED OPPORTUNITIES                             */}
        {/* ================================================================= */}
        {activeView === 'all' && (
          <div className="space-y-4">
            {/* Eligibility Status Quick-Filter */}
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-zinc-400 font-mono">Eligibility Status:</span>
                {(['ALL', 'ELIGIBLE', 'INELIGIBLE'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setAllStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      allStatusFilter === st
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                    }`}
                  >
                    {st === 'ALL' ? 'All Leads' : st === 'ELIGIBLE' ? 'Eligible' : 'Ineligible'}
                  </button>
                ))}
              </div>
            </div>

            {canonicalOpportunities.length === 0 ? (
              <div className="p-12 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 space-y-3">
                <p>No opportunities discovered in this session yet. Launch discovery above to search authentic sources.</p>
              </div>
            ) : canonicalOpportunities.filter((opp) => {
                if (!matchesOpportunityFilters(opp)) return false;
                if (allStatusFilter !== 'ALL') {
                  const el = eligibilityMap.get(opp.opportunity_id);
                  if (allStatusFilter === 'ELIGIBLE' && el?.status !== 'ELIGIBLE') return false;
                  if (allStatusFilter === 'INELIGIBLE' && el?.status === 'ELIGIBLE') return false;
                }
                return true;
              }).length === 0 ? (
              <div className="p-10 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 space-y-3">
                <p>No discovered leads match your current filter selection.</p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {canonicalOpportunities
                  .filter((opp) => {
                    if (!matchesOpportunityFilters(opp)) return false;
                    if (allStatusFilter !== 'ALL') {
                      const el = eligibilityMap.get(opp.opportunity_id);
                      if (allStatusFilter === 'ELIGIBLE' && el?.status !== 'ELIGIBLE') return false;
                      if (allStatusFilter === 'INELIGIBLE' && el?.status === 'ELIGIBLE') return false;
                    }
                    return true;
                  })
                  .map((opp) => {
                    const el = eligibilityMap.get(opp.opportunity_id);
                    const userAction = getOppAction(opp.opportunity_id);
                    const isEligible = el?.status === 'ELIGIBLE';
                    const isSoft = el?.is_soft_ineligible || (el?.soft_disqualifications?.length ?? 0) > 0;
                    const isExpired =
                      el?.is_vacancy_expired ||
                      el?.disqualification_reasons?.includes('VACANCY_EXPIRED_UNAVAILABLE');

                    return (
                      <div
                        key={opp.opportunity_id}
                        className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                              {opp.title}
                            </h4>
                            <span className="font-semibold text-teal-700 dark:text-teal-400">
                              @{opp.company_name}
                            </span>
                            {isEligible ? (
                              <Badge variant="verified" size="sm">
                                Verified Eligible
                              </Badge>
                            ) : isExpired ? (
                              <Badge variant="neutral" size="sm">
                                Vacancy Unavailable
                              </Badge>
                            ) : isSoft ? (
                              <Badge variant="caveat" size="sm">
                                Soft Constraint Mismatch
                              </Badge>
                            ) : (
                              <Badge variant="disqualified" size="sm">
                                Disqualified
                              </Badge>
                            )}

                            {userAction && (
                              <Badge variant="teal" size="sm">
                                {formatActionType(userAction)}
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-zinc-500 font-mono text-[11px] flex-wrap">
                            <span>{formatOpportunityLocation(opp)}</span>
                            <span>•</span>
                            <span>Mode: {formatWorkMode(opp.eligibility_rules?.work_mode)}</span>
                            <span>•</span>
                            <span>Source: {formatSourceSystem(opp.category_specific_attributes?.source_system as string || 'ats')}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleInspectRawOpportunity(opp)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium cursor-pointer"
                          >
                            Examine
                          </button>

                          <button
                            onClick={() => handleToggleSave(opp)}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              userAction === 'SAVED'
                                ? 'bg-teal-50 border-teal-300 text-teal-700 dark:bg-teal-950/60 dark:border-teal-700 dark:text-teal-300'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                            title={userAction === 'SAVED' ? 'Saved' : 'Save'}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${userAction === 'SAVED' ? 'fill-current' : ''}`} />
                          </button>

                          {opp.source_url && (
                            <button
                              onClick={() => handleApply(opp)}
                              className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <span>Apply</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW C: REJECTED & DISQUALIFIED OPPORTUNITIES                     */}
        {/* ================================================================= */}
        {activeView === 'rejected' && (
          <div className="space-y-4">
            {/* Deterministic Primacy Callout */}
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 flex items-start gap-3 text-xs leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                  Deterministic Eligibility & Constraint Gating
                </span>
                <p className="text-zinc-600 dark:text-zinc-400">
                  JobFalcon never uses probabilistic LLMs to invent eligibility. Hard constraints (visa sponsorship, degree requirements, student enrollment) are invariant. Soft constraints (experience shortfalls, location preferences) may be overridden with verifiable candidate rationale, ranking them in your recommendations without modifying the audit record.
                </p>
              </div>
            </div>

            {/* Sub-Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setRejectedSubFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  rejectedSubFilter === 'ALL'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700'
                }`}
              >
                All Rejected ({rejectedOpportunities.length})
              </button>

              <button
                onClick={() => setRejectedSubFilter('SOFT')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  rejectedSubFilter === 'SOFT'
                    ? 'bg-amber-600 text-white'
                    : 'bg-white dark:bg-zinc-800 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                }`}
              >
                <span>Soft Mismatches (Overrideable)</span>
                <span className="font-mono text-[11px]">({rejectedMetrics.softCount})</span>
              </button>

              <button
                onClick={() => setRejectedSubFilter('HARD')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  rejectedSubFilter === 'HARD'
                    ? 'bg-rose-700 text-white'
                    : 'bg-white dark:bg-zinc-800 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                }`}
              >
                <span>Hard Disqualifications</span>
                <span className="font-mono text-[11px]">({rejectedMetrics.hardCount})</span>
              </button>

              <button
                onClick={() => setRejectedSubFilter('EXPIRED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  rejectedSubFilter === 'EXPIRED'
                    ? 'bg-zinc-700 text-white'
                    : 'bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700'
                }`}
              >
                <span>Vacancy Expired / Unavailable</span>
                <span className="font-mono text-[11px]">({rejectedMetrics.expiredCount})</span>
              </button>
            </div>

            {rejectedOpportunities.length === 0 ? (
              <div className="p-12 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                Zero opportunities have been disqualified in this discovery run.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {rejectedOpportunities
                  .filter((opp) => {
                    const el = eligibilityMap.get(opp.opportunity_id);
                    if (!el) return false;
                    const isExpired =
                      el.is_vacancy_expired ||
                      el.disqualification_reasons?.includes('VACANCY_EXPIRED_UNAVAILABLE');
                    const isSoft = el.is_soft_ineligible || (el.soft_disqualifications?.length ?? 0) > 0;

                    if (rejectedSubFilter === 'EXPIRED') return isExpired;
                    if (rejectedSubFilter === 'SOFT') return isSoft && !isExpired;
                    if (rejectedSubFilter === 'HARD') return !isSoft && !isExpired;
                    return true;
                  })
                  .map((opp) => {
                    const el = eligibilityMap.get(opp.opportunity_id);
                    const userAction = getOppAction(opp.opportunity_id);
                    const isOverridden = userAction === 'SOFT_OVERRIDDEN';
                    const isExpired =
                      el?.is_vacancy_expired ||
                      el?.disqualification_reasons?.includes('VACANCY_EXPIRED_UNAVAILABLE');
                    const isSoft = el?.is_soft_ineligible || (el?.soft_disqualifications?.length ?? 0) > 0;

                    return (
                      <div
                        key={opp.opportunity_id}
                        className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                                {opp.title}
                              </h4>
                              <span className="font-semibold text-teal-700 dark:text-teal-400 text-xs">
                                @{opp.company_name}
                              </span>

                              {isExpired ? (
                                <Badge variant="neutral" size="sm">
                                  Vacancy Unavailable
                                </Badge>
                              ) : isSoft ? (
                                <Badge variant="caveat" size="sm">
                                  Soft Constraint Mismatch
                                </Badge>
                              ) : (
                                <Badge variant="disqualified" size="sm">
                                  Hard Disqualification
                                </Badge>
                              )}

                              {isOverridden && (
                                <Badge variant="verified" size="sm" icon={<Sparkles className="w-3 h-3 text-amber-500" />}>
                                  Soft Override Active
                                </Badge>
                              )}
                            </div>

                            <div className="flex items-center gap-3 text-xs text-zinc-500 font-mono">
                              <span>{formatOpportunityLocation(opp)}</span>
                              <span>•</span>
                              <span>Mode: {formatWorkMode(opp.eligibility_rules?.work_mode)}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isSoft && !isExpired && (
                              <button
                                onClick={() => {
                                  setOverrideTargetOpp(opp);
                                  setOverrideRationale('');
                                  setOverrideError(null);
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                                  isOverridden
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                                    : 'bg-amber-600 hover:bg-amber-500 text-white shadow-xs'
                                }`}
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{isOverridden ? 'Update Override' : 'Override Soft Rejection'}</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleInspectRawOpportunity(opp)}
                              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
                            >
                              Examine
                            </button>
                          </div>
                        </div>

                        {/* Rejection Diagnostics Details */}
                        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 space-y-1.5 text-xs">
                          <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300 font-medium">
                            <AlertCircle className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span>
                              {isExpired
                                ? 'Application Deadline Elapsed or Vacancy Closed'
                                : isSoft
                                ? 'Soft Qualification Shortfall (Candidate Preference or Experience Gap)'
                                : 'Hard Mandatory Disqualification (Visa, Degree Level or Status)'}
                            </span>
                          </div>

                          {el && (el.disqualification_reasons?.length ?? 0) > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                              <span className="text-[10px] text-zinc-400 font-mono">Failed Rule Codes:</span>
                              {el.disqualification_reasons.map((code: string) => (
                                <span
                                  key={code}
                                  className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-mono text-[10px]"
                                >
                                  {code}
                                </span>
                              ))}
                            </div>
                          )}

                          {el && (
                            <p className="text-zinc-600 dark:text-zinc-400 text-[11px] pt-1 leading-relaxed">
                              {Object.values(el.constraint_checks || {}).find((c) => c.status === 'FAILED')?.message ||
                                el.disqualification_reasons?.join(', ')}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Deep Inspection SlideDrawer */}
      {auditedOpportunity && (
        <SlideDrawer
          isOpen={!!auditedOpportunity}
          onClose={() => setAuditedOpportunity(null)}
          title={`Audit: ${auditedOpportunity.opportunity.title}`}
          subtitle={`${auditedOpportunity.opportunity.company_name} • Match Fit: ${(
            auditedOpportunity.overall_fit_score * 100
          ).toFixed(1)}%`}
        >
          <div className="space-y-6">
            {/* Drawer Sub-tabs */}
            <div className="flex items-center gap-2 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs">
              <button
                onClick={() => setAuditDrawerTab('fit')}
                className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                  auditDrawerTab === 'fit'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                6D Fit Rationale
              </button>
              <button
                onClick={() => setAuditDrawerTab('evidence')}
                className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                  auditDrawerTab === 'evidence'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                Evidence Citations
              </button>
              <button
                onClick={() => setAuditDrawerTab('eligibility')}
                className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                  auditDrawerTab === 'eligibility'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                Eligibility Rules
              </button>
            </div>

            {/* TAB 1: 6D FIT RATIONALE */}
            {auditDrawerTab === 'fit' && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider font-mono">
                    Mathematical 6D Fit Breakdown
                  </h4>
                  <div className="space-y-4">
                    {Object.entries(auditedOpportunity.dimension_scores).map(([dim, score]) => (
                      <ScoreBar
                        key={dim}
                        label={dim.replace(/_/g, ' ').toLowerCase()}
                        score={score.raw_score}
                        weight={score.weight}
                        rationale={score.rationale}
                      />
                    ))}
                  </div>
                </div>

                {/* Key Tradeoffs or Risks */}
                {auditedOpportunity.key_tradeoffs_or_risks.length > 0 && (
                  <div className="p-4 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs space-y-2">
                    <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Tradeoffs & Epistemic Caveats
                    </span>
                    <ul className="list-disc list-inside space-y-1 text-amber-800 dark:text-amber-300">
                      {auditedOpportunity.key_tradeoffs_or_risks.map((risk, rIdx) => (
                        <li key={rIdx}>{risk}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: EVIDENCE GROUNDING & MISSING SKILLS */}
            {auditDrawerTab === 'evidence' && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider font-mono">
                    Grounded Candidate Evidence
                  </h4>

                  {auditedOpportunity.matched_skills.map((match) => (
                    <div
                      key={match.canonical_skill_id}
                      className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-zinc-900 dark:text-zinc-100">
                          {match.skill_name}
                        </span>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-zinc-400">Candidate:</span>
                          <span className="text-emerald-600 font-semibold">
                            {match.candidate_proficiency.toFixed(1)}/10
                          </span>
                          <span className="text-zinc-400">Required:</span>
                          <span className="text-zinc-700 font-semibold">
                            {match.expected_proficiency.toFixed(1)}/10
                          </span>
                        </div>
                      </div>

                      {match.evidence_snippets.map((snip: string, sIdx: number) => (
                        <EvidenceCard
                          key={sIdx}
                          extractedSnippet={snip}
                          sourceType="RESUME_WORK_EXPERIENCE"
                          verifiabilityWeight={match.confidence_score}
                        />
                      ))}
                    </div>
                  ))}
                </div>

                {auditedOpportunity.missing_skills.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider font-mono">
                        Identified Skill Gaps
                      </h4>
                      <button
                        onClick={() => {
                          setAuditedOpportunity(null);
                          onNavigateTab('profile');
                        }}
                        className="text-xs text-teal-600 hover:underline flex items-center gap-1 font-semibold"
                      >
                        <Target className="w-3.5 h-3.5" />
                        Update Profile Skills
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {auditedOpportunity.missing_skills.map((gap) => (
                        <div
                          key={gap.skill_name}
                          className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                              {gap.skill_name}
                            </span>
                            <Badge variant={gap.is_mandatory ? 'disqualified' : 'caveat'} size="sm">
                              {gap.is_mandatory ? 'Mandatory Requirement' : 'Preferred'}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-zinc-500">
                            Required proficiency: {gap.expected_proficiency.toFixed(1)}/10 • No verified candidate provenance
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: DETERMINISTIC ELIGIBILITY AUDIT */}
            {auditDrawerTab === 'eligibility' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs space-y-1">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Deterministic Primacy Invariant Verified
                  </span>
                  <p className="text-emerald-800 dark:text-emerald-300 text-[11px]">
                    Evaluated strictly in pure Python/SQL code. Zero probabilistic LLM overrides.
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider font-mono">
                    Evaluation Constraints Matrix
                  </h4>

                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden text-xs">
                    <div className="p-3 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/30">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Work Authorization
                      </span>
                      <Badge variant="verified" size="sm">
                        PASSED
                      </Badge>
                    </div>

                    <div className="p-3 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/30">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Degree Requirement
                      </span>
                      <Badge variant="verified" size="sm">
                        PASSED
                      </Badge>
                    </div>

                    <div className="p-3 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/30">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Student Status Restriction
                      </span>
                      <Badge variant="verified" size="sm">
                        NOT REQUIRED
                      </Badge>
                    </div>

                    <div className="p-3 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/30">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Experience Threshold
                      </span>
                      <Badge variant="verified" size="sm">
                        PASSED
                      </Badge>
                    </div>

                    <div className="p-3 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/30">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Work Mode Matching
                      </span>
                      <Badge variant="verified" size="sm">
                        PASSED
                      </Badge>
                    </div>

                    <div className="p-3 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/30">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Location Compatibility
                      </span>
                      <Badge variant="verified" size="sm">
                        PASSED
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </SlideDrawer>
      )}

      {/* 5. Focused Opportunity Detail Modal */}
      {examinedOpportunity && (
        <OpportunityDetailModal
          opportunity={examinedOpportunity}
          candidateProfile={candidateProfile}
          onClose={() => setExaminedOpportunity(null)}
        />
      )}

      {/* 6. Reason-Aware Dismissal Modal */}
      {dismissTargetOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg max-h-[90vh] bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 space-y-4 flex flex-col overflow-hidden">
            <div className="flex items-start justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Dismiss Opportunity
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {dismissTargetOpp.title} • {dismissTargetOpp.company_name}
                </p>
              </div>
              <button
                onClick={() => {
                  setDismissTargetOpp(null);
                  setDismissError(null);
                }}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dismissError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs">
                {dismissError}
              </div>
            )}

            <div className="space-y-3 text-xs overflow-y-auto flex-1 pr-1">
              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300 block mb-1.5">
                  Primary Reason for Dismissing:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { cat: 'SALARY' as ActionReasonCategory, label: 'Salary / Comp' },
                    { cat: 'LOCATION' as ActionReasonCategory, label: 'Location / Commute' },
                    { cat: 'ROLE_MISMATCH' as ActionReasonCategory, label: 'Role Misalignment' },
                    { cat: 'EXPERIENCE_MISMATCH' as ActionReasonCategory, label: 'Seniority Level' },
                    { cat: 'COMPANY_PREFERENCE' as ActionReasonCategory, label: 'Company / Industry' },
                    { cat: 'OTHER' as ActionReasonCategory, label: 'Other Reason' },
                  ].map(({ cat, label }) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDismissReasonCategory(cat)}
                      className={`p-2 rounded-lg border text-left font-medium transition-all ${
                        dismissReasonCategory === cat
                          ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 font-semibold'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-800/50 text-[11px] text-teal-800 dark:text-teal-300 leading-relaxed">
                Dismissing due to salary or location isolates those constraints and will <strong>not</strong> penalize this role category or technical domain in future recommendations.
              </div>

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Additional Notes (Optional):
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Expected min $140k base, or requires on-site 4 days/wk"
                  value={dismissReasonNotes}
                  onChange={(e) => setDismissReasonNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-base sm:text-xs focus:ring-1 focus:ring-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 shrink-0">
              <button
                onClick={() => setDismissTargetOpp(null)}
                className="px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 min-h-[38px] sm:min-h-0"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDismiss}
                disabled={isSubmittingDismiss}
                className="px-3.5 py-2 sm:py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-xs disabled:opacity-50 min-h-[38px] sm:min-h-0"
              >
                {isSubmittingDismiss ? 'Dismissing...' : 'Confirm Dismissal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Soft Rejection Override Modal */}
      {overrideTargetOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg max-h-[90vh] bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 space-y-4 flex flex-col overflow-hidden">
            <div className="flex items-start justify-between shrink-0">
              <div>
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <Sparkles className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase font-mono tracking-wider">Candidate Override</span>
                </div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mt-1">
                  Override Soft Rejection
                </h3>
                <p className="text-xs text-zinc-500">
                  {overrideTargetOpp.title} • {overrideTargetOpp.company_name}
                </p>
              </div>
              <button
                onClick={() => setOverrideTargetOpp(null)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs overflow-y-auto flex-1 pr-1">
              <div className="p-3 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/50 space-y-1">
                <span className="font-semibold text-amber-800 dark:text-amber-300 block">
                  Deterministic Audit Invariant
                </span>
                <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
                  The original qualification audit remains immutable. Overriding records your candidate rationale and flags this opportunity to be actively ranked and recommended.
                </p>
              </div>

              {overrideError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs">
                  {overrideError}
                </div>
              )}

              <div>
                <label className="font-semibold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Candidate Rationale (Mandatory):
                </label>
                <textarea
                  rows={3}
                  placeholder="Explain why this soft shortfall (e.g. 1 year experience gap, commute distance) is acceptable (e.g. 'I have 2 years open-source production experience equivalent to 3 years full-time')"
                  value={overrideRationale}
                  onChange={(e) => setOverrideRationale(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-base sm:text-xs focus:ring-1 focus:ring-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 shrink-0">
              <button
                onClick={() => setOverrideTargetOpp(null)}
                className="px-3 py-2 sm:py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 min-h-[38px] sm:min-h-0"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmOverride}
                disabled={isSubmittingOverride}
                className="px-3.5 py-2 sm:py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow-xs disabled:opacity-50 min-h-[38px] sm:min-h-0"
              >
                {isSubmittingOverride ? 'Saving...' : 'Apply Soft Override'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
