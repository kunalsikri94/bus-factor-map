export type RiskLevel = "critical" | "high" | "medium" | "low";
export type ReportFormat = "text" | "json";

export interface CommitFileChange {
  path: string;
  additions: number;
  deletions: number;
  lines: number;
}

export interface GitCommit {
  hash: string;
  authorName: string;
  authorEmail: string;
  date: string;
  files: CommitFileChange[];
}

export interface RepositoryInfo {
  path: string;
  branch?: string;
  head?: string;
  remote?: string;
}

export interface AnalysisOptions {
  since: string;
  moduleDepth: number;
  minActiveCommits: number;
  minActiveLines: number;
  ownerThreshold: number;
  include: string[];
  exclude: string[];
}

export interface ContributorStats {
  key: string;
  name: string;
  email: string;
  commits: number;
  files: number;
  additions: number;
  deletions: number;
  lines: number;
  firstCommit: string;
  lastCommit: string;
  share: number;
}

export interface RiskItem {
  kind: "file" | "module";
  path: string;
  module: string;
  riskLevel: RiskLevel;
  riskScore: number;
  totalCommits: number;
  totalLinesChanged: number;
  additions: number;
  deletions: number;
  contributorCount: number;
  activeMaintainerCount: number;
  ownershipShare: number;
  topContributor?: ContributorStats;
  activeMaintainers: ContributorStats[];
  contributors: ContributorStats[];
  firstTouched: string;
  lastTouched: string;
  reasons: string[];
  lowSignal: boolean;
}

export interface AnalysisSummary {
  filesAnalyzed: number;
  modulesAnalyzed: number;
  contributorsAnalyzed: number;
  commitsAnalyzed: number;
  singleMaintainerFiles: number;
  singleMaintainerModules: number;
  criticalFiles: number;
  highFiles: number;
  mediumFiles: number;
  lowFiles: number;
  criticalModules: number;
  highModules: number;
  projectRiskScore: number;
}

export interface AnalysisReport {
  schemaVersion: 1;
  generatedAt: string;
  repository: RepositoryInfo;
  options: AnalysisOptions;
  summary: AnalysisSummary;
  files: RiskItem[];
  modules: RiskItem[];
  contributors: ContributorStats[];
}
