# Contributing

Thanks for helping improve Bus Factor Map.

## Development

```bash
npm install
npm run check
```

Run the CLI locally:

```bash
npm run build
node dist/cli.js /path/to/repo --html bus-factor-map.html
```

## Pull Requests

- Keep changes focused and explain the maintainer problem they solve.
- Add tests for scoring, parsing, or report behavior changes.
- Avoid adding runtime dependencies unless they remove meaningful complexity.
- Keep output useful for public open-source projects with noisy histories.

## Scoring Changes

Scoring should stay explainable. If you change risk levels or thresholds, update the README and include test coverage that shows why the new behavior is better.
