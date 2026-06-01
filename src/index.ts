import { resolve } from "node:path";
import { analyzeHistory, resolveAnalysisOptions } from "./analyze.js";
import { assertGitRepository, getRepositoryInfo, getTrackedFiles, readGitHistory } from "./git.js";
import type { AnalysisOptions, AnalysisReport } from "./types.js";

export { DEFAULT_ANALYSIS_OPTIONS, analyzeHistory, resolveAnalysisOptions } from "./analyze.js";
export { parseGitLog, readGitHistory } from "./git.js";
export { DEFAULT_EXCLUDES, moduleForPath, normalizeGitPath } from "./path-utils.js";
export type {
  AnalysisOptions,
  AnalysisReport,
  AnalysisSummary,
  CommitFileChange,
  ContributorStats,
  GitCommit,
  RepositoryInfo,
  RiskItem,
  RiskLevel
} from "./types.js";

export function createAnalysisReport(
  repoPath: string,
  optionsInput: Partial<AnalysisOptions> = {}
): AnalysisReport {
  const resolvedRepoPath = resolve(repoPath);
  const options = resolveAnalysisOptions(optionsInput);

  assertGitRepository(resolvedRepoPath);

  const repository = getRepositoryInfo(resolvedRepoPath);
  const trackedFiles = getTrackedFiles(resolvedRepoPath);
  const commits = readGitHistory(resolvedRepoPath, options.since);

  return analyzeHistory(commits, trackedFiles, options, repository);
}
