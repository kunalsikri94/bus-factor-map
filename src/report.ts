import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { AnalysisReport, RiskItem } from "./types.js";

export function formatTextReport(report: AnalysisReport, limit = 15): string {
  const lines = [
    `Bus Factor Map: ${report.repository.path}`,
    `Branch: ${report.repository.branch ?? "unknown"} | HEAD: ${shortSha(report.repository.head)}`,
    `Window: ${report.options.since} | Commits: ${report.summary.commitsAnalyzed}`,
    `Files: ${report.summary.filesAnalyzed} | Single-maintainer files: ${report.summary.singleMaintainerFiles} | Project risk: ${report.summary.projectRiskScore}/100`,
    "",
    "Top risky modules",
    ...formatRows(report.modules.slice(0, limit)),
    "",
    "Top risky files",
    ...formatRows(report.files.slice(0, limit))
  ];

  return `${lines.join("\n")}\n`;
}

export function writeJsonReport(path: string, report: AnalysisReport): void {
  writeFile(path, `${JSON.stringify(report, null, 2)}\n`);
}

export function writeHtmlReport(path: string, report: AnalysisReport): void {
  writeFile(path, renderHtmlReport(report));
}

export function renderHtmlReport(report: AnalysisReport): string {
  const data = JSON.stringify(report).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Bus Factor Map</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #f7f8fa;
      --panel: #ffffff;
      --ink: #20242b;
      --muted: #626b78;
      --line: #d9dee7;
      --critical: #b42318;
      --critical-bg: #fff0ed;
      --high: #b45309;
      --high-bg: #fff7ed;
      --medium: #0f766e;
      --medium-bg: #effcf8;
      --low: #2f6f4e;
      --low-bg: #f0f9f3;
      --focus: #2563eb;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 15px;
      line-height: 1.45;
    }

    header {
      background: #ffffff;
      border-bottom: 1px solid var(--line);
    }

    main, .header-inner {
      width: min(1180px, calc(100% - 32px));
      margin: 0 auto;
    }

    .header-inner {
      padding: 28px 0 22px;
    }

    h1 {
      margin: 0 0 8px;
      font-size: 30px;
      line-height: 1.15;
      letter-spacing: 0;
    }

    h2 {
      margin: 34px 0 12px;
      font-size: 18px;
      letter-spacing: 0;
    }

    p {
      margin: 0;
      color: var(--muted);
    }

    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 14px;
      margin-top: 16px;
      color: var(--muted);
      font-size: 13px;
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(5, minmax(120px, 1fr));
      gap: 10px;
      margin: 22px 0 0;
    }

    .stat {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 14px;
      min-height: 86px;
    }

    .stat strong {
      display: block;
      font-size: 28px;
      line-height: 1;
      margin-bottom: 8px;
    }

    .stat span {
      color: var(--muted);
      font-size: 13px;
    }

    .toolbar {
      display: grid;
      grid-template-columns: minmax(180px, 1fr) 160px 160px;
      gap: 10px;
      margin: 28px 0 16px;
    }

    input, select {
      width: 100%;
      min-height: 40px;
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 8px 10px;
      color: var(--ink);
      background: #ffffff;
      font: inherit;
    }

    input:focus, select:focus {
      outline: 2px solid var(--focus);
      outline-offset: 1px;
    }

    .map {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      gap: 10px;
    }

    .tile {
      background: var(--panel);
      border: 1px solid var(--line);
      border-top: 5px solid var(--low);
      border-radius: 8px;
      min-height: 132px;
      padding: 12px;
    }

    .tile.critical { border-top-color: var(--critical); }
    .tile.high { border-top-color: var(--high); }
    .tile.medium { border-top-color: var(--medium); }
    .tile.low { border-top-color: var(--low); }

    .tile-title {
      display: block;
      min-height: 38px;
      overflow-wrap: anywhere;
      font-weight: 700;
    }

    .tile-data {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 12px;
      color: var(--muted);
      font-size: 13px;
    }

    .risk {
      display: inline-flex;
      align-items: center;
      min-height: 24px;
      border-radius: 999px;
      padding: 2px 9px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .risk.critical { color: var(--critical); background: var(--critical-bg); }
    .risk.high { color: var(--high); background: var(--high-bg); }
    .risk.medium { color: var(--medium); background: var(--medium-bg); }
    .risk.low { color: var(--low); background: var(--low-bg); }

    .table-wrap {
      overflow-x: auto;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      min-width: 860px;
    }

    th, td {
      padding: 11px 12px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: top;
    }

    th {
      color: var(--muted);
      font-size: 12px;
      text-transform: uppercase;
      background: #fbfcfe;
    }

    td.path {
      max-width: 340px;
      overflow-wrap: anywhere;
      font-weight: 650;
    }

    td.reason {
      color: var(--muted);
      max-width: 420px;
    }

    .empty {
      padding: 20px;
      color: var(--muted);
    }

    footer {
      width: min(1180px, calc(100% - 32px));
      margin: 34px auto;
      color: var(--muted);
      font-size: 13px;
    }

    @media (max-width: 760px) {
      main, .header-inner, footer {
        width: min(100% - 20px, 1180px);
      }

      .stats {
        grid-template-columns: repeat(2, minmax(120px, 1fr));
      }

      .toolbar {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <h1>Bus Factor Map</h1>
      <p id="subtitle"></p>
      <div class="meta" id="meta"></div>
      <div class="stats" id="stats"></div>
    </div>
  </header>
  <main>
    <section>
      <h2>Module Map</h2>
      <div class="map" id="module-map"></div>
    </section>
    <section>
      <h2>Risk Table</h2>
      <div class="toolbar">
        <input id="search" type="search" placeholder="Search paths or maintainers">
        <select id="kind">
          <option value="files">Files</option>
          <option value="modules">Modules</option>
        </select>
        <select id="level">
          <option value="all">All risk levels</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Risk</th>
              <th>Path</th>
              <th>Owner</th>
              <th>Active</th>
              <th>Share</th>
              <th>Commits</th>
              <th>Changed</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody id="rows"></tbody>
        </table>
        <div class="empty" id="empty" hidden>No matching paths.</div>
      </div>
    </section>
  </main>
  <footer>
    Generated by Bus Factor Map. Scores are triage signals based on recent git history.
  </footer>
  <script>
    const report = ${data};
    const rank = { critical: 4, high: 3, medium: 2, low: 1 };
    const state = { kind: 'files', level: 'all', search: '' };

    const subtitle = document.getElementById('subtitle');
    const meta = document.getElementById('meta');
    const stats = document.getElementById('stats');
    const moduleMap = document.getElementById('module-map');
    const rows = document.getElementById('rows');
    const empty = document.getElementById('empty');
    const search = document.getElementById('search');
    const kind = document.getElementById('kind');
    const level = document.getElementById('level');

    subtitle.textContent = report.repository.path;
    meta.innerHTML = [
      'Branch: ' + esc(report.repository.branch || 'unknown'),
      'HEAD: ' + esc(shortSha(report.repository.head)),
      'Window: ' + esc(report.options.since),
      'Generated: ' + esc(new Date(report.generatedAt).toLocaleString())
    ].map(function (item) { return '<span>' + item + '</span>'; }).join('');

    stats.innerHTML = [
      ['Project risk', report.summary.projectRiskScore + '/100'],
      ['Files analyzed', report.summary.filesAnalyzed],
      ['Single-maintainer files', report.summary.singleMaintainerFiles],
      ['Critical files', report.summary.criticalFiles],
      ['High-risk modules', report.summary.highModules]
    ].map(function (item) {
      return '<div class="stat"><strong>' + esc(item[1]) + '</strong><span>' + esc(item[0]) + '</span></div>';
    }).join('');

    moduleMap.innerHTML = report.modules.slice(0, 24).map(function (item) {
      return '<article class="tile ' + esc(item.riskLevel) + '">' +
        '<span class="tile-title">' + esc(item.path) + '</span>' +
        '<span class="risk ' + esc(item.riskLevel) + '">' + esc(item.riskLevel) + ' ' + item.riskScore + '</span>' +
        '<div class="tile-data">' +
          '<span>Owner<br><strong>' + esc(ownerName(item)) + '</strong></span>' +
          '<span>Share<br><strong>' + percent(item.ownershipShare) + '</strong></span>' +
          '<span>Active<br><strong>' + item.activeMaintainerCount + '</strong></span>' +
          '<span>Changes<br><strong>' + item.totalLinesChanged + '</strong></span>' +
        '</div>' +
      '</article>';
    }).join('');

    search.addEventListener('input', function () {
      state.search = search.value.toLowerCase();
      renderRows();
    });

    kind.addEventListener('change', function () {
      state.kind = kind.value;
      renderRows();
    });

    level.addEventListener('change', function () {
      state.level = level.value;
      renderRows();
    });

    renderRows();

    function renderRows() {
      const source = state.kind === 'modules' ? report.modules : report.files;
      const filtered = source.filter(matchesState).sort(function (a, b) {
        return rank[b.riskLevel] - rank[a.riskLevel] || b.riskScore - a.riskScore || a.path.localeCompare(b.path);
      });

      rows.innerHTML = filtered.map(function (item) {
        return '<tr>' +
          '<td><span class="risk ' + esc(item.riskLevel) + '">' + esc(item.riskLevel) + ' ' + item.riskScore + '</span></td>' +
          '<td class="path">' + esc(item.path) + '</td>' +
          '<td>' + esc(ownerName(item)) + '</td>' +
          '<td>' + item.activeMaintainerCount + '</td>' +
          '<td>' + percent(item.ownershipShare) + '</td>' +
          '<td>' + item.totalCommits + '</td>' +
          '<td>' + item.totalLinesChanged + '</td>' +
          '<td class="reason">' + esc(item.reasons.join(' ')) + '</td>' +
        '</tr>';
      }).join('');

      empty.hidden = filtered.length !== 0;
    }

    function matchesState(item) {
      if (state.level !== 'all' && item.riskLevel !== state.level) {
        return false;
      }

      if (!state.search) {
        return true;
      }

      const haystack = [
        item.path,
        item.module,
        ownerName(item),
        item.reasons.join(' ')
      ].join(' ').toLowerCase();

      return haystack.includes(state.search);
    }

    function ownerName(item) {
      return item.topContributor ? item.topContributor.name : 'Unknown';
    }

    function percent(value) {
      return Math.round((value || 0) * 100) + '%';
    }

    function shortSha(value) {
      return value ? String(value).slice(0, 12) : 'unknown';
    }

    function esc(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  </script>
</body>
</html>
`;
}

function formatRows(items: RiskItem[]): string[] {
  if (items.length === 0) {
    return ["  No paths matched the selected history window."];
  }

  return [
    "  Level      Score  Active  Share  Owner                 Path",
    "  ---------  -----  ------  -----  --------------------  ----",
    ...items.map((item) => {
      const owner = truncate(item.topContributor?.name ?? "Unknown", 20).padEnd(20);
      return `  ${item.riskLevel.padEnd(9)}  ${String(item.riskScore).padStart(5)}  ${String(
        item.activeMaintainerCount
      ).padStart(6)}  ${formatPercent(item.ownershipShare).padStart(5)}  ${owner}  ${item.path}`;
    })
  ];
}

function writeFile(path: string, contents: string): void {
  const absolutePath = resolve(path);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, contents, "utf8");
}

function shortSha(value?: string): string {
  return value ? value.slice(0, 12) : "unknown";
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function truncate(value: string, length: number): string {
  return value.length <= length ? value : `${value.slice(0, length - 3)}...`;
}
