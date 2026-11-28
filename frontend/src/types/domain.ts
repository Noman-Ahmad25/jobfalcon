/**
 * Domain types mirroring backend Pydantic v2 schemas for JobFalcon.
 */

export type OpportunityCategory =
  | 'INTERNSHIP'
  | 'FULL_TIME_JOB'
  | 'PART_TIME_JOB'
  | 'APPRENTICESHIP'
  | 'FELLOWSHIP'
  | 'CONTRACT';

export type WorkMode = 'REMOTE' | 'HYBRID' | 'ON_SITE';

export type DegreeLevel =
  | 'NONE'
  | 'HIGH_SCHOOL'
  | 'ASSOCIATE'
  | 'BACHELORS'
  | 'MASTERS'
  | 'DOCTORATE';

export type EvidenceSourceType =
  | 'RESUME_WORK_EXPERIENCE'
  | 'RESUME_PROJECT'
  | 'VERIFIED_CODE_REPOSITORY'
  | 'ACADEMIC_TRANSCRIPT'
  | 'CERTIFICATION'
  | 'SELF_REPORTED_UNVERIFIED'
  | 'LIVE_ATS_POSTING'
  | 'TAXONOMY_BENCHMARK';

export type CareerPathRelationship = 'CURRENT' | 'TARGET' | 'ADJACENT';

export interface EvidenceRecord {
  evidence_id: string;
  source_type: EvidenceSourceType;
  source_uri?: string | null;
  extracted_snippet: string;
  observed_at: string;
  verifiability_weight: number;
}

export interface AssessedSkill {
  canonical_skill_id: string;
  skill_name: string;
  proficiency_score: number;
  confidence_score: number;
  evidence_records: EvidenceRecord[];
  last_practiced_date?: string | null;
}

export interface CareerPathNode {
  occupation_code: string;
  title: string;
  relationship_type: CareerPathRelationship;
  adjacency_similarity: number;
  missing_core_skill_ids: string[];
}

export interface CandidateEligibilityProfile {
  authorized_country_codes: string[];
  requires_visa_sponsorship: boolean;
  highest_degree_level: DegreeLevel;
  is_currently_enrolled_student: boolean;
  expected_graduation_date?: string | null;
  total_full_time_experience_months: number;
  allowed_opportunity_categories: OpportunityCategory[];
  allowed_work_modes: WorkMode[];
  preferred_locations: string[];
}

export interface CandidateCareerProfile {
  user_id: string;
  display_name?: string | null;
  headline?: string | null;
  location?: string | null;
  bio?: string | null;
  profile_version: number;
  assessed_skills: AssessedSkill[];
  work_experiences?: ExtractedWorkExperience[];
  projects?: ExtractedProject[];
  education?: ExtractedEducation[];
  current_career_path?: CareerPathNode | null;
  target_career_paths: CareerPathNode[];
  adjacent_career_paths: CareerPathNode[];
  eligibility_constraints: CandidateEligibilityProfile;
  overall_profile_confidence: number;
}

export interface OpportunityEligibilityRules {
  opportunity_category: OpportunityCategory;
  eligible_country_codes: string[];
  sponsors_work_visa: boolean;
  minimum_degree_required: DegreeLevel;
  requires_active_student_status: boolean;
  allowed_graduation_window_start?: string | null;
  allowed_graduation_window_end?: string | null;
  min_experience_months: number;
  max_experience_months?: number | null;
  work_mode: WorkMode;
  location_city_country: string[];
  application_deadline?: string | null;
  display_location?: string;
}

export interface OpportunitySkillRequirement {
  canonical_skill_id: string;
  skill_name: string;
  is_mandatory: boolean;
  minimum_proficiency_expected: number;
}

export interface PolymorphicOpportunity {
  opportunity_id: string;
  minhash_signature_hex: string;
  title: string;
  company_name: string;
  company_domain_verified: boolean;
  mapped_occupation_code: string;
  eligibility_rules: OpportunityEligibilityRules;
  skill_requirements: OpportunitySkillRequirement[];
  category_specific_attributes: Record<string, unknown>;
  sanitized_summary: string;
  source_url: string;
  posted_at: string;
  discovered_at: string;
  completeness_score: number;
  trust_score: number;
  is_duplicate: boolean;
  display_location?: string;
}

export type EligibilityStatus =
  | 'ELIGIBLE'
  | 'ELIGIBLE_WITH_UNCERTAINTY'
  | 'INELIGIBLE';

export type ConstraintStatus = 'PASSED' | 'FAILED' | 'UNCERTAIN' | 'WAIVED';

export interface ConstraintCheckResult {
  constraint_name: string;
  status: ConstraintStatus;
  rule_code: string;
  message: string;
  details: Record<string, unknown>;
  is_soft_failure?: boolean;
  is_vacancy_unavailable?: boolean;
}

export interface EligibilityResult {
  opportunity_id: string;
  user_id: string;
  status: EligibilityStatus;
  is_eligible: boolean;
  disqualification_reasons: string[];
  hard_disqualifications?: string[];
  soft_disqualifications?: string[];
  is_vacancy_expired?: boolean;
  is_soft_ineligible?: boolean;
  uncertainty_caveats: string[];
  constraint_checks: Record<string, ConstraintCheckResult>;
  evaluated_at: string;
}

export interface DuplicateRecord {
  duplicate_id: string;
  canonical_opportunity_id: string;
  duplicate_opportunity_id: string;
  similarity_score: number;
  similarity_method: 'EXACT_SHINGLE_JACCARD' | 'MINHASH_ESTIMATE';
  source_url: string;
  detected_at: string;
  reasons: string[];
}

export interface OpportunityCluster {
  canonical_opportunity: PolymorphicOpportunity;
  duplicate_records: DuplicateRecord[];
  all_source_urls: string[];
  cluster_size: number;
}

export interface DeduplicationResult {
  canonical_opportunities: PolymorphicOpportunity[];
  duplicate_opportunities: PolymorphicOpportunity[];
  duplicate_records: DuplicateRecord[];
  clusters: Record<string, OpportunityCluster>;
  total_evaluated: number;
  canonical_count: number;
  duplicate_count: number;
}

export interface PipelineEvaluationRequest {
  candidate_profile: CandidateCareerProfile;
  opportunities?: PolymorphicOpportunity[];
  deduplication_threshold?: number;
  reference_time?: string | null;
}

export interface PipelineEvaluationResponse {
  candidate_id: string;
  total_submitted: number;
  canonical_count: number;
  duplicate_count: number;
  eligible_canonical_count: number;
  uncertain_canonical_count: number;
  ineligible_canonical_count: number;
  canonical_opportunities: PolymorphicOpportunity[];
  eligible_opportunities: PolymorphicOpportunity[];
  duplicate_records: DuplicateRecord[];
  clusters: Record<string, OpportunityCluster>;
  eligibility_results: EligibilityResult[];
  execution_metadata: Record<string, unknown>;
}

export interface CandidateProfilingRequest {
  user_id: string;
  resume_text?: string | null;
  project_descriptions?: string[];
  work_experience_text?: string | null;
  explicit_skills?: string[];
  education_text?: string | null;
  target_roles?: string[];
  save_to_repository?: boolean;
}

export interface ExtractedEvidenceSnippet {
  source_type: EvidenceSourceType;
  exact_quote: string;
  verifiability_weight: number;
  context_label?: string | null;
}

export interface ExtractedSkillClaim {
  skill_name: string;
  canonical_skill_id: string;
  proficiency_score: number;
  confidence_score: number;
  evidence_snippets: ExtractedEvidenceSnippet[];
  is_explicitly_stated: boolean;
  last_practiced_date?: string | null;
}

export interface ExtractedWorkExperience {
  role_title: string;
  company_name: string;
  start_date?: string | null;
  end_date?: string | null;
  is_current: boolean;
  responsibilities: string[];
  technologies_used: string[];
}

export interface ExtractedProject {
  project_name: string;
  description: string;
  technologies: string[];
  repository_url?: string | null;
}

export interface ExtractedEducation {
  institution_name: string;
  degree_level: DegreeLevel;
  field_of_study?: string | null;
  graduation_date?: string | null;
  is_enrolled: boolean;
}

export interface EpistemicUncertainties {
  ambiguities: string[];
  contradictions: string[];
  unsupported_claims: string[];
}

export interface CandidateProfilingResponse {
  user_id: string;
  profile_version: number;
  extracted_profile: CandidateCareerProfile;
  work_experiences: ExtractedWorkExperience[];
  projects: ExtractedProject[];
  education: ExtractedEducation[];
  stated_skills_count: number;
  inferred_skills_count: number;
  epistemic_uncertainties: EpistemicUncertainties;
  raw_evidence_count: number;
  is_persisted: boolean;
  metadata: {
    duration_ms: number;
    input_char_count: number;
    provider: string;
    [key: string]: unknown;
  };
}

export type ConnectorStatus =
  | 'CONNECTED'
  | 'MOCKED_FALLBACK'
  | 'UNAVAILABLE_MISSING_BINARY'
  | 'UNAVAILABLE'
  | 'MISCONFIGURED'
  | 'DEGRADED'
  | 'RATE_LIMITED'
  | 'ERROR';

export interface DiscoverySearchQuery {
  query_id: string;
  role_title: string;
  query_string: string;
  expanded_keywords: string[];
  category: OpportunityCategory;
  work_modes: WorkMode[];
  target_locations: string[];
  target_country_codes: string[];
  seniority_level: string;
  relationship_type: CareerPathRelationship;
}

export interface RoleMappingTarget {
  role_title: string;
  canonical_occupation_code: string;
  relationship_type: CareerPathRelationship;
  confidence_score: number;
  matched_skill_names: string[];
  missing_skill_names: string[];
  queries: DiscoverySearchQuery[];
}

export interface DiscoveryQueryPlan {
  candidate_id: string;
  target_roles: RoleMappingTarget[];
  all_queries: DiscoverySearchQuery[];
  generated_at: string;
  metadata: Record<string, unknown>;
}

export interface ConnectorHealthReport {
  connector_id: string;
  source_name: string;
  connector_type: string;
  status: ConnectorStatus;
  is_mock_fallback: boolean;
  details: Record<string, unknown>;
  last_checked: string;
}

export interface DiscoveryConnectorReport {
  connector_id: string;
  source_name: string;
  status: ConnectorStatus;
  raw_count: number;
  latency_ms: number;
  error_message?: string | null;
}

export interface DiscoveryRunRequest {
  candidate_profile?: CandidateCareerProfile | null;
  user_id?: string | null;
  connector_ids?: string[] | null;
  max_results_per_connector?: number;
  deduplication_threshold?: number;
  simulate_failure_connector?: string | null;
  persist_to_repository?: boolean;
  mock_mode?: boolean;
}

export interface DiscoveryRunResponse {
  candidate_id: string;
  query_plan: DiscoveryQueryPlan;
  connector_reports: DiscoveryConnectorReport[];
  total_discovered: number;
  canonical_count: number;
  duplicate_count: number;
  eligible_count: number;
  uncertain_count: number;
  ineligible_count: number;
  canonical_opportunities: PolymorphicOpportunity[];
  eligible_opportunities: PolymorphicOpportunity[];
  duplicate_clusters: Record<string, OpportunityCluster>;
  duplicate_records: DuplicateRecord[];
  eligibility_results: EligibilityResult[];
  execution_metadata: Record<string, unknown>;
}

export type WorkflowStage =
  | 'INITIALIZING'
  | 'STRATEGY_FORMULATION'
  | 'SEARCHING'
  | 'EVALUATING'
  | 'GAP_ANALYSIS'
  | 'ADAPTING'
  | 'RANKING'
  | 'FINALIZING'
  | 'COMPLETED'
  | 'FAILED';

export type TerminationReason =
  | 'COVERAGE_SATISFIED'
  | 'MAX_ITERATIONS_REACHED'
  | 'BUDGET_EXHAUSTED'
  | 'ALL_SOURCES_EXHAUSTED'
  | 'ABORTED_ERROR';

export interface WorkflowTimelineEvent {
  timestamp: string;
  stage: WorkflowStage;
  event_type: string;
  summary: string;
  details: Record<string, unknown>;
}

export interface SearchStrategy {
  strategy_summary: string;
  target_role_priorities: string[];
  target_coverage_goal: number;
  selected_connector_ids: string[];
  initial_queries: DiscoverySearchQuery[];
}

export type OpportunityRejectionCode =
  | 'INVALID_URL'
  | 'PLACEHOLDER_DOMAIN'
  | 'SYNTHETIC_RESULT'
  | 'NOT_AN_OPPORTUNITY'
  | 'COLLECTION_PAGE'
  | 'INFORMATIONAL_CONTENT'
  | 'EXPIRED'
  | 'EXPERIENCE_MISMATCH'
  | 'CATEGORY_MISMATCH'
  | 'COUNTRY_UNAUTHORIZED'
  | 'DUPLICATE'
  | 'UNVERIFIABLE'
  | 'OTHER_HARD_CONSTRAINT'
  | 'INSUFFICIENT_INDICATORS';

export interface CoverageAssessment {
  is_coverage_sufficient: boolean;
  total_eligible_canonical: number;
  verified_opportunity_count?: number;
  duplicate_rate?: number;
  quality_summary?: string;
  target_role_coverage: Record<string, number>;
  identified_gaps: string[];
  recommended_action: string;
}

export interface AdaptationEvent {
  iteration: number;
  identified_gap: string;
  adaptation_type: string;
  action_summary: string;
  new_query: DiscoverySearchQuery;
  target_connector_ids: string[];
}

export interface AdaptiveDiscoveryRequest {
  candidate_profile?: CandidateCareerProfile | null;
  user_id?: string | null;
  target_coverage_goal?: number;
  max_iterations?: number;
  max_tool_calls?: number;
  connector_ids?: string[] | null;
  deduplication_threshold?: number;
  simulate_failure_connector?: string | null;
  force_adaptive_gap_for_testing?: boolean;
  persist_to_repository?: boolean;
  enable_live_discovery?: boolean;
  rank_recommendations?: boolean;
  weight_profile_name?: string;
}

export interface AdaptiveDiscoveryResponse {
  workflow_id: string;
  candidate_id: string;
  termination_reason: TerminationReason;
  iterations_completed: number;
  total_tool_calls: number;
  search_strategy: SearchStrategy;
  coverage_assessment: CoverageAssessment;
  adaptation_history: AdaptationEvent[];
  total_discovered_raw: number;
  canonical_count: number;
  duplicate_count: number;
  eligible_count: number;
  uncertain_count: number;
  ineligible_count: number;
  canonical_opportunities: PolymorphicOpportunity[];
  eligible_opportunities: PolymorphicOpportunity[];
  duplicate_clusters: Record<string, OpportunityCluster>;
  duplicate_records: DuplicateRecord[];
  eligibility_results: EligibilityResult[];
  connector_health: ConnectorHealthReport[];
  recommendations?: RankingResponse | null;
  timeline_events: WorkflowTimelineEvent[];
  rejections_by_code?: Record<string, number>;
  sources_queried?: string[];
  verified_opportunity_count?: number;
  search_outcomes?: Array<{
    connector_id: string;
    query_string: string;
    status: string;
    raw_count: number;
    filtered_count: number;
    latency_ms: number;
    error_message?: string | null;
  }>;
  search_calls_by_source?: Record<string, number>;
  search_failures_count?: number;
  collection_pages_rejected?: number;
  stopping_condition_summary?: string;
  discovery_summary_notice?: string;
  execution_metadata: Record<string, unknown>;
}

export type DiscoveryRunStatus =
  | 'CREATED'
  | 'INITIALIZING'
  | 'STRATEGY_FORMULATION'
  | 'SEARCHING'
  | 'COLLECTING'
  | 'NORMALIZING'
  | 'DEDUPLICATING'
  | 'EVALUATING'
  | 'RANKING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
  | 'PARTIALLY_COMPLETED';

export interface DiscoveryRun {
  run_id: string;
  candidate_id: string;
  status: DiscoveryRunStatus;
  termination_reason?: TerminationReason | null;
  started_at: string;
  completed_at?: string | null;
  iterations_completed: number;
  total_tool_calls: number;
  target_coverage_goal: number;
  connector_health: ConnectorHealthReport[];
  timeline_events: WorkflowTimelineEvent[];
  adaptation_history: AdaptationEvent[];
  search_strategy?: SearchStrategy | null;
  coverage_assessment?: CoverageAssessment | null;
  total_discovered_raw: number;
  canonical_count: number;
  duplicate_count: number;
  eligible_count: number;
  uncertain_count: number;
  ineligible_count: number;
  canonical_opportunity_ids: string[];
  eligible_opportunity_ids: string[];
  rejections_by_code?: Record<string, number>;
  sources_queried?: string[];
  verified_opportunity_count?: number;
  search_outcomes?: Array<{
    connector_id: string;
    query_string: string;
    status: string;
    raw_count: number;
    filtered_count: number;
    latency_ms: number;
    error_message?: string | null;
  }>;
  search_calls_by_source?: Record<string, number>;
  response?: AdaptiveDiscoveryResponse | null;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DiscoveryRunStreamEvent {
  run_id: string;
  candidate_id: string;
  status: DiscoveryRunStatus;
  event_type: string;
  summary: string;
  stage?: WorkflowStage | null;
  data: Record<string, unknown>;
  timestamp: string;
}

export type RankingDimension =
  | 'SKILL_ALIGNMENT'
  | 'CAREER_ALIGNMENT'
  | 'GROWTH_POTENTIAL'
  | 'MARKET_RELEVANCE'
  | 'PREFERENCE_FIT'
  | 'QUALIFICATION_FIT';

export interface SkillMatchEvidence {
  canonical_skill_id: string;
  skill_name: string;
  candidate_proficiency: number;
  expected_proficiency: number;
  confidence_score: number;
  is_mandatory: boolean;
  evidence_snippets: string[];
  match_quality: number;
}

export interface SkillGap {
  canonical_skill_id: string;
  skill_name: string;
  is_mandatory: boolean;
  expected_proficiency: number;
  candidate_proficiency?: number | null;
  gap_type: string;
}

export interface DimensionScoreBreakdown {
  dimension: RankingDimension;
  raw_score: number;
  weight: number;
  weighted_score: number;
  rationale: string;
  caveats_or_missing_data: string[];
}

export interface RankedOpportunity {
  rank: number;
  overall_fit_score: number;
  opportunity: PolymorphicOpportunity;
  eligibility_status: EligibilityStatus;
  is_eligible: boolean;
  eligibility_caveats: string[];
  dimension_scores: Record<RankingDimension, DimensionScoreBreakdown>;
  matched_skills: SkillMatchEvidence[];
  missing_skills: SkillGap[];
  growth_skills: string[];
  recommendation_rationale: string;
  key_tradeoffs_or_risks: string[];
  provenance_info: Record<string, unknown>;
}

export interface RankingRequest {
  candidate_profile?: CandidateCareerProfile | null;
  user_id?: string | null;
  opportunities?: PolymorphicOpportunity[] | null;
  weight_profile_name?: string;
  custom_weights?: Record<string, number> | null;
  include_ineligible_in_audit?: boolean;
  top_k?: number;
}

export interface RankingResponse {
  evaluation_id: string;
  candidate_id: string;
  model_version: string;
  weight_profile_used: string;
  weights: Record<string, number>;
  total_candidates_evaluated: number;
  total_eligible_ranked: number;
  total_ineligible_excluded: number;
  ranked_recommendations: RankedOpportunity[];
  excluded_ineligible: Record<string, unknown>[];
  evaluation_timestamp: string;
  execution_metadata: Record<string, unknown>;
}

// =============================================================================
// Milestone 11: Explanations & Career Gap Analysis
// =============================================================================

export type RequirementEvidenceStatus =
  | 'SUPPORTED'
  | 'PARTIALLY_SUPPORTED'
  | 'NOT_EVIDENCED'
  | 'REQUIREMENT_UNCLEAR';

export interface EvidenceCitation {
  evidence_id: string;
  source_type: EvidenceSourceType;
  source_uri?: string | null;
  snippet: string;
  verifiability_weight: number;
  observed_at?: string | null;
}

export interface RequirementExplanation {
  canonical_skill_id: string;
  skill_name: string;
  status: RequirementEvidenceStatus;
  is_mandatory: boolean;
  candidate_proficiency?: number | null;
  expected_proficiency?: number | null;
  confidence_score?: number | null;
  citations: EvidenceCitation[];
  status_rationale: string;
}

export interface OpportunityExplanation {
  opportunity_id: string;
  title: string;
  company_name: string;
  overall_fit_score: number;
  rank?: number | null;
  why_matches_summary: string;
  top_driving_dimensions: string[];
  matched_requirements: RequirementExplanation[];
  partially_supported_requirements: RequirementExplanation[];
  skill_gaps: RequirementExplanation[];
  eligibility_verdict: EligibilityStatus;
  eligibility_explanation: string;
  eligibility_caveats: string[];
  career_relevance: string;
  growth_opportunity: string;
  limitations_and_uncertainties: string[];
  is_llm_polished: boolean;
  fallback_used: boolean;
  generated_at: string;
}

export type GapStatus =
  | 'NOT_DEMONSTRATED'
  | 'PROFICIENCY_UNCERTAIN'
  | 'REQUIREMENT_UNCLEAR';

export type GapImportance = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'NICE_TO_HAVE';

export type GapActionType =
  | 'PROJECT_ENHANCEMENT'
  | 'PORTFOLIO_BUILD'
  | 'CONCEPT_STUDY'
  | 'EVIDENCE_COLLECTION';

export interface CareerGapItem {
  canonical_skill_id: string;
  skill_name: string;
  gap_status: GapStatus;
  importance: GapImportance;
  is_mandatory: boolean;
  candidate_proficiency?: number | null;
  expected_proficiency?: number | null;
  confidence_score?: number | null;
  supporting_evidence: EvidenceCitation[];
  why_it_matters: string;
  suggested_action: string;
  relevant_target_roles: string[];
  relevant_opportunities: string[];
}

export interface CareerImprovementSuggestion {
  suggestion_id: string;
  action_type: GapActionType;
  title: string;
  description: string;
  proportional_stage: string;
  targeted_gaps: string[];
  supported_roles: string[];
  disclaimer: string;
}

export interface CandidateCareerGapAnalysisResponse {
  user_id: string;
  analyzed_at: string;
  target_roles_analyzed: string[];
  total_opportunities_analyzed: number;
  total_gaps_identified: number;
  prioritized_gaps: CareerGapItem[];
  suggested_improvements: CareerImprovementSuggestion[];
}

// =============================================================================
// Milestone 12: Career Path Intelligence & Personalized Development Planning
// =============================================================================

export type TargetRoleRelationship =
  | 'DIRECT_TARGET'
  | 'ADJACENT_OPTION'
  | 'EXPLORATORY_POSSIBILITY';

export type RoleReadiness =
  | 'PURSUABLE_NOW'
  | 'ATTAINABLE_WITH_DEVELOPMENT'
  | 'EXPLORATORY';

export type ActionHorizon = 'SHORT_TERM' | 'LONG_TERM';

export type ActionProgressStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'ABANDONED';

export type SkillRequirementImportance =
  | 'EXPLICITLY_REQUIRED'
  | 'EMPLOYER_PREFERRED'
  | 'TAXONOMY_INFERRED'
  | 'UNCERTAIN_IMPORTANCE';

export interface OpportunityCoverageSummary {
  matching_opportunity_count: number;
  sample_opportunity_titles: string[];
  sample_sources: string[];
  coverage_limitation_note?: string | null;
}

export interface RoleTargetAssessment {
  role_title: string;
  canonical_occupation_code?: string | null;
  relationship: TargetRoleRelationship;
  readiness: RoleReadiness;
  skill_overlap_ratio: number;
  supporting_skills: string[];
  supporting_evidence: EvidenceCitation[];
  critical_gaps: string[];
  eligibility_uncertainties: string[];
  opportunity_coverage: OpportunityCoverageSummary;
  feasibility_rationale: string;
}

export interface CareerPathNodeView {
  node_id: string;
  role_title: string;
  canonical_occupation_code?: string | null;
  relationship: TargetRoleRelationship;
  readiness: RoleReadiness;
  skill_overlap_ratio: number;
  core_competencies: string[];
}

export interface CareerPathTransitionEdge {
  edge_id: string;
  source_role: string;
  target_role: string;
  transition_type: string;
  basis_description: string;
  transferable_skills: string[];
  development_gaps: string[];
  feasibility_score: number;
  estimated_effort_level: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface CareerPathGraph {
  nodes: CareerPathNodeView[];
  edges: CareerPathTransitionEdge[];
  baseline_role_title?: string | null;
  is_cycle_free: boolean;
}

export interface OpportunitySkillSignal {
  skill_name: string;
  signal_type: SkillRequirementImportance;
  frequency_in_sample: number;
  supporting_job_titles: string[];
  supporting_sources: string[];
}

export interface OpportunityMarketInsight {
  total_opportunities_analyzed: number;
  data_sufficiency_level: string;
  sources_represented: string[];
  recurring_skills: OpportunitySkillSignal[];
  limitation_disclosure: string;
}

export interface DevelopmentActionItem {
  action_id: string;
  skill_or_capability: string;
  motivating_gap_id?: string | null;
  motivating_gap_description: string;
  target_roles_supported: string[];
  supported_opportunities_count: number;
  action_type: GapActionType;
  horizon: ActionHorizon;
  concrete_activity: string;
  measurable_completion_criterion: string;
  verifiable_evidence_to_produce: string;
  priority: GapImportance;
  priority_rationale: string;
  dependencies: string[];
  status: ActionProgressStatus;
  completed_at?: string | null;
  candidate_notes?: string | null;
  verification_artifact_url?: string | null;
}

export interface PersonalizedDevelopmentPlan {
  plan_id: string;
  user_id: string;
  generated_at: string;
  updated_at: string;
  plan_summary: string;
  short_term_actions: DevelopmentActionItem[];
  long_term_actions: DevelopmentActionItem[];
  total_actions: number;
  market_insights: OpportunityMarketInsight;
  ethical_disclaimer: string;
}

export interface CareerPathAssessmentResponse {
  user_id: string;
  assessed_at: string;
  role_assessments: RoleTargetAssessment[];
  career_path_graph: CareerPathGraph;
  development_plan: PersonalizedDevelopmentPlan;
  total_target_roles: number;
  total_adjacent_roles: number;
  total_exploratory_roles: number;
}

export interface UpdateActionProgressRequest {
  status: ActionProgressStatus;
  verification_artifact_url?: string | null;
  candidate_notes?: string | null;
}

// =============================================================================
// Profile Lifecycle & Onboarding
// =============================================================================

export interface CandidateProfileSummary {
  user_id: string;
  display_name: string;
  overall_profile_confidence: number;
  profile_version: number;
  skill_count: number;
  target_role: string | null;
}

export interface StructuredProfileCreateRequest {
  user_id: string;
  display_name: string;
  headline?: string;
  highest_degree_level: string;
  is_currently_enrolled_student: boolean;
  expected_graduation_date?: string;
  total_full_time_experience_months: number;
  authorized_country_codes: string[];
  requires_visa_sponsorship: boolean;
  allowed_opportunity_categories: string[];
  allowed_work_modes: string[];
  preferred_locations: string[];
  target_role_title: string;
  target_occupation_code: string;
  adjacent_role_title?: string;
  adjacent_occupation_code?: string;
  location?: string;
  bio?: string;
  work_experiences?: ExtractedWorkExperience[];
  education?: ExtractedEducation[];
  projects?: ExtractedProject[];
  initial_skills: Array<{
    skill_name: string;
    proficiency_score: number;
    evidence_snippet: string;
  }>;
}

// =============================================================================
// Market Search & Market Intelligence
// =============================================================================

export interface OpportunitySearchRequest {
  query?: string | null;
  location?: string | null;
  work_mode?: WorkMode | null;
  category?: OpportunityCategory | null;
  target_role?: string | null;
  min_experience_max_months?: number | null;
  skills?: string[];
  page?: number;
  page_size?: number;
}

export interface OpportunitySearchResponse {
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  opportunities: PolymorphicOpportunity[];
  applied_filters: Record<string, unknown>;
}

export interface MarketSkillDemand {
  skill_name: string;
  count: number;
  percentage: number;
  is_mandatory_count: number;
  is_preferred_count: number;
}

export interface MarketSkillCombination {
  skills: string[];
  co_occurrence_count: number;
}

export interface MarketIntelligenceResponse {
  total_opportunities_analyzed: number;
  unique_employers_count: number;
  analysis_scope_summary: string;
  top_skills: MarketSkillDemand[];
  top_skill_combinations: MarketSkillCombination[];
  experience_distribution: Record<string, number>;
  work_mode_distribution: Record<string, number>;
  top_role_families: Array<{
    title: string;
    count: number;
    percentage: number;
  }>;
  data_integrity_notice: string;
}

// =============================================================================
// Candidate Opportunity Actions & Interaction Transitions
// =============================================================================

export type ActionType =
  | 'SAVED'
  | 'APPLIED'
  | 'DISMISSED'
  | 'SOFT_OVERRIDDEN'
  | 'UNSAVED'
  | 'RESTORED';

export type ActionReasonCategory =
  | 'SALARY'
  | 'LOCATION'
  | 'ROLE_MISMATCH'
  | 'COMPANY_PREFERENCE'
  | 'EXPERIENCE_OVERRIDE'
  | 'COMMUTE_OVERRIDE'
  | 'QUALIFICATION_OVERRIDE'
  | 'GENERAL';

export interface CandidateOpportunityActionRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  action_type: ActionType;
  previous_state?: string | null;
  reason_category?: ActionReasonCategory | null;
  user_notes?: string | null;
  soft_override_rationale?: string | null;
  created_at: string;
}

export interface RecordActionRequest {
  user_id?: string | null;
  action_type: ActionType;
  reason_category?: ActionReasonCategory | null;
  user_notes?: string | null;
  soft_override_rationale?: string | null;
}

export interface CandidateActionsSummary {
  user_id: string;
  saved_opportunity_ids: string[];
  applied_opportunity_ids: string[];
  dismissed_opportunity_ids: string[];
  soft_overridden_opportunity_ids: string[];
  latest_actions_by_opp: Record<string, ActionType>;
  total_actions_recorded: number;
}

// =============================================================================
// Career Memory & Lineage
// =============================================================================

export type MemoryType =
  | 'CAREER_GOAL'
  | 'SKILL_CORRECTION'
  | 'PREFERENCE_SHIFT'
  | 'FEEDBACK_SIGNAL'
  | 'MARKET_NOTE';

export type ProvenanceLevel =
  | 'VERIFIED'
  | 'USER_PROVIDED'
  | 'AI_INFERRED'
  | 'OUTDATED';

export interface CandidateCareerMemoryItem {
  memory_id: string;
  user_id: string;
  memory_type: MemoryType;
  statement: string;
  provenance_level: ProvenanceLevel;
  source_context?: string | null;
  confidence_score: number;
  version: number;
  superseded_by?: string | null;
  change_reason?: string | null;
  is_active: boolean;
  effective_from: string;
  effective_to?: string | null;
  created_at: string;
}

export interface CreateMemoryRequest {
  memory_type: MemoryType;
  statement: string;
  provenance_level?: ProvenanceLevel;
  source_context?: string;
  confidence_score?: number;
}

export interface UpdateMemoryRequest {
  statement: string;
  change_reason: string;
  provenance_level?: ProvenanceLevel;
  confidence_score?: number;
}

export interface MemoryHistoryResponse {
  memory_id: string;
  user_id: string;
  active_version?: CandidateCareerMemoryItem | null;
  version_history: CandidateCareerMemoryItem[];
}

// =============================================================================
// Grounded Market Intelligence & Visual Analytics
// =============================================================================

export type SampleConfidenceTier =
  | 'HIGH'
  | 'MODERATE'
  | 'DIRECTIONAL'
  | 'EMERGING'
  | 'EMPTY';

export interface SalaryDistributionMetrics {
  sample_size: number;
  currency?: string | null;
  min?: number | null;
  p25?: number | null;
  median?: number | null;
  p75?: number | null;
  max?: number | null;
}

export interface MarketResearchReportRecord {
  report_id: string;
  role_title: string;
  country_code: string;
  mapped_occupation_code?: string | null;
  career_track: string;
  sample_size: number;
  confidence_score: number;
  sample_confidence_tier: SampleConfidenceTier;
  core_skills: MarketSkillDemand[];
  preferred_skills: MarketSkillDemand[];
  top_skill_combinations: MarketSkillCombination[];
  salary_distribution?: SalaryDistributionMetrics | null;
  work_mode_distribution: Record<string, number>;
  experience_distribution: Record<string, number>;
  top_role_families: Array<{ occupation_code: string; count: number; percentage: number }>;
  unique_employers_count: number;
  top_employers: string[];
  adjacent_career_paths: Array<{ path_title: string; opportunity_count: number; overlap_ratio: number }>;
  synthesis_markdown: string;
  data_integrity_notice: string;
  generated_at: string;
  expires_at?: string | null;
}








