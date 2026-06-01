import { describe, expect, it } from "vitest";
import { analyzeHistory } from "../src/analyze.js";
import type { GitCommit, RepositoryInfo } from "../src/types.js";

const repository: RepositoryInfo = {
  path: "/repo",
  branch: "main",
  head: "abc123"
};

describe("analyzeHistory", () => {
  it("flags files and modules with one active maintainer", () => {
    const commits: GitCommit[] = [
      commit("a1", "Ada", "ada@example.com", "2026-01-01T00:00:00.000Z", [
        ["src/core/risk.ts", 80, 5],
        ["src/ui/report.ts", 20, 0]
      ]),
      commit("a2", "Ada", "ada@example.com", "2026-02-01T00:00:00.000Z", [
        ["src/core/risk.ts", 30, 10]
      ]),
      commit("b1", "Ben", "ben@example.com", "2026-03-01T00:00:00.000Z", [
        ["src/ui/report.ts", 25, 5]
      ])
    ];

    const report = analyzeHistory(
      commits,
      ["src/core/risk.ts", "src/ui/report.ts"],
      {
        minActiveCommits: 2,
        minActiveLines: 20,
        ownerThreshold: 0.75
      },
      repository
    );

    const coreFile = report.files.find((file) => file.path === "src/core/risk.ts");
    const uiFile = report.files.find((file) => file.path === "src/ui/report.ts");

    expect(coreFile?.activeMaintainerCount).toBe(1);
    expect(coreFile?.topContributor?.name).toBe("Ada");
    expect(coreFile?.riskLevel).toBe("critical");
    expect(uiFile?.contributorCount).toBe(2);
    expect(report.summary.singleMaintainerFiles).toBe(1);
  });

  it("ignores files that are not currently tracked or are excluded", () => {
    const commits: GitCommit[] = [
      commit("a1", "Ada", "ada@example.com", "2026-01-01T00:00:00.000Z", [
        ["src/active.ts", 10, 0],
        ["dist/generated.js", 500, 0],
        ["src/deleted.ts", 90, 0]
      ])
    ];

    const report = analyzeHistory(commits, ["src/active.ts"], {}, repository);

    expect(report.files.map((file) => file.path)).toEqual(["src/active.ts"]);
    expect(report.summary.filesAnalyzed).toBe(1);
  });

  it("aggregates modules separately from files", () => {
    const commits: GitCommit[] = [
      commit("a1", "Ada", "ada@example.com", "2026-01-01T00:00:00.000Z", [
        ["src/core/a.ts", 40, 0]
      ]),
      commit("b1", "Ben", "ben@example.com", "2026-02-01T00:00:00.000Z", [
        ["src/core/b.ts", 40, 0]
      ])
    ];

    const report = analyzeHistory(
      commits,
      ["src/core/a.ts", "src/core/b.ts"],
      { moduleDepth: 2, minActiveLines: 20 },
      repository
    );
    const module = report.modules.find((item) => item.path === "src/core");

    expect(module?.contributorCount).toBe(2);
    expect(module?.activeMaintainerCount).toBe(2);
  });
});

function commit(
  hash: string,
  authorName: string,
  authorEmail: string,
  date: string,
  files: Array<[string, number, number]>
): GitCommit {
  return {
    hash,
    authorName,
    authorEmail,
    date,
    files: files.map(([path, additions, deletions]) => ({
      path,
      additions,
      deletions,
      lines: Math.max(1, additions + deletions)
    }))
  };
}
