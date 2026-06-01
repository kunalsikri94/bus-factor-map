import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import type { GitCommit, RepositoryInfo } from "./types.js";
import { normalizeGitPath } from "./path-utils.js";

const RECORD_SEPARATOR = "\x1e";
const FIELD_SEPARATOR = "\x1f";

export function assertGitRepository(repoPath: string): void {
  runGit(repoPath, ["rev-parse", "--show-toplevel"]);
}

export function getRepositoryInfo(repoPath: string): RepositoryInfo {
  const normalizedPath = resolve(repoPath);

  return {
    path: normalizedPath,
    branch: optionalGit(repoPath, ["rev-parse", "--abbrev-ref", "HEAD"]),
    head: optionalGit(repoPath, ["rev-parse", "HEAD"]),
    remote: optionalGit(repoPath, ["config", "--get", "remote.origin.url"])
  };
}

export function getTrackedFiles(repoPath: string): string[] {
  const output = runGit(repoPath, ["ls-files"]);
  return output
    .split("\n")
    .map(normalizeGitPath)
    .filter(Boolean);
}

export function readGitHistory(repoPath: string, since: string): GitCommit[] {
  const output = runGit(repoPath, [
    "-c",
    "core.quotePath=false",
    "log",
    `--since=${since}`,
    "--find-renames",
    "--numstat",
    "--date=iso-strict",
    `--format=${RECORD_SEPARATOR}%H${FIELD_SEPARATOR}%an${FIELD_SEPARATOR}%ae${FIELD_SEPARATOR}%aI`,
    "--",
    "."
  ]);

  return parseGitLog(output);
}

export function parseGitLog(output: string): GitCommit[] {
  return output
    .split(RECORD_SEPARATOR)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map(parseCommitChunk)
    .filter((commit): commit is GitCommit => commit !== undefined);
}

function parseCommitChunk(chunk: string): GitCommit | undefined {
  const [header, ...fileLines] = chunk.split("\n");
  const [hash, authorName, authorEmail, date] = header.split(FIELD_SEPARATOR);

  if (!hash || !date) {
    return undefined;
  }

  const files = fileLines
    .map(parseNumstatLine)
    .filter((change): change is NonNullable<ReturnType<typeof parseNumstatLine>> => change !== undefined);

  return {
    hash,
    authorName: authorName || "Unknown",
    authorEmail: authorEmail || "",
    date,
    files
  };
}

function parseNumstatLine(line: string) {
  if (!line.trim()) {
    return undefined;
  }

  const parts = line.split("\t");

  if (parts.length < 3) {
    return undefined;
  }

  const additions = parseGitNumber(parts[0]);
  const deletions = parseGitNumber(parts[1]);
  const path = normalizeGitPath(parts.slice(2).join("\t"));
  const lines = Math.max(1, additions + deletions);

  return {
    path,
    additions,
    deletions,
    lines
  };
}

function parseGitNumber(value: string): number {
  return value === "-" ? 0 : Number.parseInt(value, 10) || 0;
}

function optionalGit(repoPath: string, args: string[]): string | undefined {
  try {
    const output = runGit(repoPath, args).trim();
    return output.length > 0 ? output : undefined;
  } catch {
    return undefined;
  }
}

function runGit(repoPath: string, args: string[]): string {
  try {
    return execFileSync("git", ["-C", repoPath, ...args], {
      encoding: "utf8",
      maxBuffer: 1024 * 1024 * 200,
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`git ${args.join(" ")} failed in ${repoPath}: ${message}`);
  }
}
