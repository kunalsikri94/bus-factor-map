# Bus Factor Map

Bus Factor Map analyzes a git repository and highlights files or modules that appear to rely on only one active maintainer. It is built for open-source maintainers who want a practical map of sustainability risk before knowledge gets stuck in one person's head.

## What It Shows

- Files with one active maintainer in recent git history.
- Modules where one contributor owns most recent changes.
- Top contributors, ownership share, commit count, and last-touch dates.
- A static HTML report that can be shared in issues, discussions, or maintainer meetings.
- JSON output for dashboards and automation.

## Install

Use from source today:

```bash
git clone https://github.com/kunalsikri94/bus-factor-map.git
cd bus-factor-map
npm install
npm run build
node dist/cli.js /path/to/repo --html bus-factor-map.html
```

After the npm package is published:

```bash
npm install -g bus-factor-map
```

For local development:

```bash
npm install
npm run build
node dist/cli.js .
```

## Usage

Analyze the current repository:

```bash
bus-factor-map .
```

Generate a shareable HTML report:

```bash
bus-factor-map . --html bus-factor-map.html
```

Generate HTML and JSON:

```bash
bus-factor-map . --html bus-factor-map.html --json bus-factor-map.json
```

Tune the window and scoring inputs:

```bash
bus-factor-map . \
  --since "12 months ago" \
  --module-depth 2 \
  --min-active-commits 2 \
  --min-active-lines 20 \
  --owner-threshold 0.7
```

Exclude generated or noisy paths:

```bash
bus-factor-map . --exclude "fixtures/**" --exclude "*.snap"
```

## CLI Options

| Option | Default | Description |
| --- | --- | --- |
| `--since <value>` | `18 months ago` | Git-compatible history window. |
| `--html <path>` | none | Write a static HTML report. |
| `--json <path>` | none | Write JSON output. |
| `--format <text|json>` | `text` | Print text summary or JSON to stdout. |
| `--module-depth <n>` | `2` | Group files by the first `n` path segments. |
| `--min-active-commits <n>` | `2` | Commits needed for a contributor to count as active on a file/module. |
| `--min-active-lines <n>` | `20` | Changed lines needed for a contributor to count as active. |
| `--owner-threshold <n>` | `0.75` | Share of recent changed lines that marks a dominant owner. |
| `--exclude <glob>` | built-in defaults | Exclude paths. Can be repeated. |
| `--include <glob>` | none | Include only matching paths. Can be repeated. |

## Scoring Model

Bus Factor Map uses git history, not CODEOWNERS. For each tracked file, it sums recent changed lines by author, counts commits, and identifies active maintainers using the commit and changed-line thresholds. Modules are scored by aggregating file-level history into path groups.

Risk increases when:

- Only one active maintainer appears in the selected history window.
- The top contributor owns a high share of recent changed lines.
- Only one contributor has touched the file or module.

Risk decreases when:

- Several active maintainers have meaningful recent changes.
- The signal is very small, such as a file touched only once.

The result is a triage map, not a judgment of maintainers. Use it to find places where pairing, documentation, issue labeling, or reviewer rotation would help.

## GitHub Actions Example

```yaml
name: Bus Factor Map

on:
  workflow_dispatch:
  schedule:
    - cron: "0 12 * * 1"

jobs:
  map:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx bus-factor-map . --html bus-factor-map.html --json bus-factor-map.json
      - uses: actions/upload-artifact@v4
        with:
          name: bus-factor-map
          path: |
            bus-factor-map.html
            bus-factor-map.json
```

## Publishing

Before the first public npm release:

```bash
npm run check
npm publish
```

The package name `bus-factor-map` was available on npm when this project was scaffolded.

## Contributing

Contributions are welcome. Good first areas:

- Better language-specific module grouping.
- Optional CODEOWNERS comparison.
- Maintainer alias files for contributors with multiple emails.
- SARIF or GitHub Step Summary output.

Please read `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md`.
