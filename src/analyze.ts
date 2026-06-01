import type {
  AnalysisOptions,
  AnalysisReport,
  ContributorStats,
  GitCommit,
  RepositoryInfo,
  RiskItem,
  RiskLevel
} from "./types.js";
import { DEFAULT_EXCLUDES, makePathFilter, moduleForPath, normalizeGitPath } from "./path-utils.js";

export const DEFAULT_ANALYSIS_OPTIONS: AnalysisOptions = {
  since: "18 months ago",
  moduleDepth: 2,
  minActiveCommits: 2,
  minActiveLines: 20,
  ownerThreshold: 0.75,
  include: [],
  exclude: DEFAULT_EXCLUDES
};

interface MutableContributor extends ContributorStats {
  commitHashes: Set<string>;
  filePaths: Set<string>;
}

interface MutableBucket {
  kind: "file" | "module";
  path: string;
  module: string;
  totalLinesChanged: number;
  additions: number;
  deletions: number;
  firstTouched: string;
  lastTouched: string;
  commitHashes: Set<string>;
  contributors: Map<string, MutableContributor>;
}

export function resolveAnalysisOptions(options: Partial<AnalysisOptions> = {}): AnalysisOptions {
  return {
    since: options.since ?? DEFAULT_ANALYSIS_OPTIONS.since,
    moduleDepth: options.moduleDepth ?? DEFAULT_ANALYSIS_OPTIONS.moduleDepth,
    minActiveCommits: options.minActiveCommits ?? DEFAULT_ANALYSIS_OPTIONS.minActiveCommits,
    minActiveLines: options.minActiveLines ?? DEFAULT_ANALYSIS_OPTIONS.minActiveLines,
    ownerThreshold: options.ownerThreshold ?? DEFAULT_ANALYSIS_OPTIONS.ownerThreshold,
    include: options.include ?? DEFAULT_ANALYSIS_OPTIONS.include,
    exclude: [...DEFAULT_ANALYSIS_OPTIONS.exclude, ...(options.exclude ?? [])]
  };
}

export function analyzeHistory(
  commits: GitCommit[],
  trackedFiles: string[],
  optionsInput: Partial<AnalysisOptions>,
  repository: RepositoryInfo
): AnalysisReport {
  const options = resolveAnalysisOptions(optionsInput);
  const pathFilter = makePathFilter(options.include, options.exclude);
  const tracked = new Set(trackedFiles.map(normalizeGitPath).filter(pathFilter));
  const fileBuckets = new Map<string, MutableBucket>();
  const moduleBuckets = new Map<string, MutableBucket>();
  const globalContributors = new Map<string, MutableContributor>();

  for (const commit of commits) {
    const seenFilesInCommit = new Set<string>();
    const seenModulesInCommit = new Set<string>();

    for (const change of commit.files) {
      const path = normalizeGitPath(change.path);

      if (!tracked.has(path) || !pathFilter(path)) {
        continue;
      }

      const modulePath = moduleForPath(path, options.moduleDepth);
      const fileBucket = getBucket(fileBuckets, "file", path, modulePath, commit.date);
      const moduleBucket = getBucket(moduleBuckets, "module", modulePath, modulePath, commit.date);

      addChange(fileBucket, commit, change.additions, change.deletions, path, seenFilesInCommit);
      addChange(moduleBucket, commit, change.additions, change.deletions, path, seenModulesInCommit);
      addContributorChange(globalContributors, commit, change.additions, change.deletions, path);
    }
  }

  const files = Array.from(fileBuckets.values())
    .map((bucket) => finalizeBucket(bucket, options))
    .sort(compareRiskItems);
  const modules = Array.from(moduleBuckets.values())
    .map((bucket) => finalizeBucket(bucket, options))
    .sort(compareRiskItems);
  const contributors = Array.from(globalContributors.values())
    .map(toPublicContributor)
    .sort((a, b) => b.lines - a.lines || b.commits - a.commits || a.name.localeCompare(b.name));

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    repository,
    options,
    summary: buildSummary(files, modules, contributors, commits.length),
    files,
    modules,
    contributors
  };
}

function getBucket(
  buckets: Map<string, MutableBucket>,
  kind: "file" | "module",
  path: string,
  modulePath: string,
  date: string
): MutableBucket {
  const existing = buckets.get(path);

  if (existing) {
    return existing;
  }

  const bucket: MutableBucket = {
    kind,
    path,
    module: modulePath,
    totalLinesChanged: 0,
    additions: 0,
    deletions: 0,
    firstTouched: date,
    lastTouched: date,
    commitHashes: new Set<string>(),
    contributors: new Map<string, MutableContributor>()
  };

  buckets.set(path, bucket);
  return bucket;
}

function addChange(
  bucket: MutableBucket,
  commit: GitCommit,
  additions: number,
  deletions: number,
  path: string,
  seenInCommit: Set<string>
): void {
  const lines = Math.max(1, additions + deletions);
  bucket.totalLinesChanged += lines;
  bucket.additions += additions;
  bucket.deletions += deletions;

  if (!seenInCommit.has(bucket.path)) {
    bucket.commitHashes.add(commit.hash);
    seenInCommit.add(bucket.path);
  }

  bucket.firstTouched = earlierDate(bucket.firstTouched, commit.date);
  bucket.lastTouched = laterDate(bucket.lastTouched, commit.date);
  addContributorChange(bucket.contributors, commit, additions, deletions, path);
}

function addContributorChange(
  contributors: Map<string, MutableContributor>,
  commit: GitCommit,
  additions: number,
  deletions: number,
  path: string
): void {
  const key = contributorKey(commit.authorName, commit.authorEmail);
  const lines = Math.max(1, additions + deletions);
  let contributor = contributors.get(key);

  if (!contributor) {
    contributor = {
      key,
      name: commit.authorName || "Unknown",
      email: commit.authorEmail || "",
      commits: 0,
      files: 0,
      additions: 0,
      deletions: 0,
      lines: 0,
      firstCommit: commit.date,
      lastCommit: commit.date,
      share: 0,
      commitHashes: new Set<string>(),
      filePaths: new Set<string>()
    };
    contributors.set(key, contributor);
  }

  if (!contributor.commitHashes.has(commit.hash)) {
    contributor.commitHashes.add(commit.hash);
    contributor.commits += 1;
  }

  contributor.filePaths.add(path);
  contributor.files = contributor.filePaths.size;
  contributor.additions += additions;
  contributor.deletions += deletions;
  contributor.lines += lines;
  contributor.firstCommit = earlierDate(contributor.firstCommit, commit.date);
  contributor.lastCommit = laterDate(contributor.lastCommit, commit.date);
}

function finalizeBucket(bucket: MutableBucket, options: AnalysisOptions): RiskItem {
  const contributors = Array.from(bucket.contributors.values())
    .map((contributor) => ({
      ...toPublicContributor(contributor),
      share: bucket.totalLinesChanged > 0 ? contributor.lines / bucket.totalLinesChanged : 0
    }))
    .sort((a, b) => b.lines - a.lines || b.commits - a.commits || a.name.localeCompare(b.name));
  const topContributor = contributors[0];
  const ownershipShare = topContributor?.share ?? 0;
  const activeByThreshold = contributors.filter(
    (contributor) =>
      contributor.commits >= options.minActiveCommits || contributor.lines >= options.minActiveLines
  );
  const usedFallbackMaintainer = activeByThreshold.length === 0 && contributors.length > 0;
  const activeMaintainers = usedFallbackMaintainer ? contributors.slice(0, 1) : activeByThreshold;
  const lowSignal = bucket.commitHashes.size <= 1 || bucket.totalLinesChanged < options.minActiveLines;
  const riskScore = scoreRisk({
    activeMaintainerCount: activeMaintainers.length,
    contributorCount: contributors.length,
    lowSignal,
    ownershipShare,
    ownerThreshold: options.ownerThreshold,
    usedFallbackMaintainer
  });
  const riskLevel = riskLevelForScore(riskScore);

  return {
    kind: bucket.kind,
    path: bucket.path,
    module: bucket.module,
    riskLevel,
    riskScore,
    totalCommits: bucket.commitHashes.size,
    totalLinesChanged: bucket.totalLinesChanged,
    additions: bucket.additions,
    deletions: bucket.deletions,
    contributorCount: contributors.length,
    activeMaintainerCount: activeMaintainers.length,
    ownershipShare,
    topContributor,
    activeMaintainers,
    contributors,
    firstTouched: bucket.firstTouched,
    lastTouched: bucket.lastTouched,
    reasons: buildReasons({
      activeMaintainers,
      contributorCount: contributors.length,
      lowSignal,
      ownershipShare,
      ownerThreshold: options.ownerThreshold,
      topContributor,
      usedFallbackMaintainer
    }),
    lowSignal
  };
}

function scoreRisk(input: {
  activeMaintainerCount: number;
  contributorCount: number;
  lowSignal: boolean;
  ownershipShare: number;
  ownerThreshold: number;
  usedFallbackMaintainer: boolean;
}): number {
  let score = Math.round(input.ownershipShare * 40);

  if (input.activeMaintainerCount === 1) {
    score += 35;
  } else if (input.activeMaintainerCount === 2) {
    score += 15;
  } else if (input.activeMaintainerCount >= 3) {
    score -= 5;
  }

  if (input.contributorCount === 1) {
    score += 10;
  }

  if (input.ownershipShare >= input.ownerThreshold) {
    score += 10;
  }

  if (input.lowSignal) {
    score -= 8;
  }

  if (input.usedFallbackMaintainer) {
    score -= 8;
  }

  return Math.max(0, Math.min(100, score));
}

function riskLevelForScore(score: number): RiskLevel {
  if (score >= 85) {
    return "critical";
  }

  if (score >= 70) {
    return "high";
  }

  if (score >= 50) {
    return "medium";
  }

  return "low";
}

function buildReasons(input: {
  activeMaintainers: ContributorStats[];
  contributorCount: number;
  lowSignal: boolean;
  ownershipShare: number;
  ownerThreshold: number;
  topContributor?: ContributorStats;
  usedFallbackMaintainer: boolean;
}): string[] {
  const reasons: string[] = [];

  if (input.activeMaintainers.length === 1 && input.topContributor) {
    reasons.push(`Only ${input.activeMaintainers[0].name} appears active in this history window.`);
  }

  if (input.ownershipShare >= input.ownerThreshold && input.topContributor) {
    reasons.push(
      `${input.topContributor.name} owns ${formatPercent(input.ownershipShare)} of recent changed lines.`
    );
  }

  if (input.contributorCount === 1) {
    reasons.push("Only one contributor touched this path in the selected window.");
  }

  if (input.usedFallbackMaintainer) {
    reasons.push("No contributor crossed the active thresholds; the top contributor is used for triage.");
  }

  if (input.lowSignal) {
    reasons.push("Low signal: this path has a small amount of recent history.");
  }

  return reasons;
}

function buildSummary(
  files: RiskItem[],
  modules: RiskItem[],
  contributors: ContributorStats[],
  commitsAnalyzed: number
) {
  const criticalFiles = countLevel(files, "critical");
  const highFiles = countLevel(files, "high");
  const mediumFiles = countLevel(files, "medium");
  const lowFiles = countLevel(files, "low");
  const criticalModules = countLevel(modules, "critical");
  const highModules = countLevel(modules, "high");

  return {
    filesAnalyzed: files.length,
    modulesAnalyzed: modules.length,
    contributorsAnalyzed: contributors.length,
    commitsAnalyzed,
    singleMaintainerFiles: files.filter((file) => file.activeMaintainerCount === 1).length,
    singleMaintainerModules: modules.filter((module) => module.activeMaintainerCount === 1).length,
    criticalFiles,
    highFiles,
    mediumFiles,
    lowFiles,
    criticalModules,
    highModules,
    projectRiskScore: projectRiskScore(files)
  };
}

function projectRiskScore(files: RiskItem[]): number {
  if (files.length === 0) {
    return 0;
  }

  const topRisk = files.slice(0, Math.min(files.length, 25));
  const total = topRisk.reduce((sum, file) => sum + file.riskScore, 0);
  return Math.round(total / topRisk.length);
}

function countLevel(items: RiskItem[], level: RiskLevel): number {
  return items.filter((item) => item.riskLevel === level).length;
}

function compareRiskItems(a: RiskItem, b: RiskItem): number {
  return (
    b.riskScore - a.riskScore ||
    b.totalLinesChanged - a.totalLinesChanged ||
    b.totalCommits - a.totalCommits ||
    a.path.localeCompare(b.path)
  );
}

function contributorKey(name: string, email: string): string {
  return (email || name || "unknown").trim().toLowerCase();
}

function toPublicContributor(contributor: MutableContributor): ContributorStats {
  return {
    key: contributor.key,
    name: contributor.name,
    email: contributor.email,
    commits: contributor.commits,
    files: contributor.files,
    additions: contributor.additions,
    deletions: contributor.deletions,
    lines: contributor.lines,
    firstCommit: contributor.firstCommit,
    lastCommit: contributor.lastCommit,
    share: contributor.share
  };
}

function earlierDate(current: string, next: string): string {
  return Date.parse(next) < Date.parse(current) ? next : current;
}

function laterDate(current: string, next: string): string {
  return Date.parse(next) > Date.parse(current) ? next : current;
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}
