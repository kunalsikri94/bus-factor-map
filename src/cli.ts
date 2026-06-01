#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createAnalysisReport } from "./index.js";
import { formatTextReport, writeHtmlReport, writeJsonReport } from "./report.js";
import type { AnalysisOptions, ReportFormat } from "./types.js";

interface CliOptions extends Partial<AnalysisOptions> {
  repoPath: string;
  html?: string;
  json?: string;
  format: ReportFormat;
  help: boolean;
  version: boolean;
}

main();

function main(): void {
  try {
    const options = parseArgs(process.argv.slice(2));

    if (options.help) {
      process.stdout.write(helpText());
      return;
    }

    if (options.version) {
      process.stdout.write(`${packageVersion()}\n`);
      return;
    }

    const report = createAnalysisReport(options.repoPath, options);

    if (options.json) {
      writeJsonReport(options.json, report);
    }

    if (options.html) {
      writeHtmlReport(options.html, report);
    }

    if (options.format === "json") {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(formatTextReport(report));

      if (options.html) {
        process.stdout.write(`HTML report written to ${resolve(options.html)}\n`);
      }

      if (options.json) {
        process.stdout.write(`JSON report written to ${resolve(options.json)}\n`);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`bus-factor-map: ${message}\n`);
    process.exitCode = 1;
  }
}

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = {
    repoPath: process.cwd(),
    format: "text",
    help: false,
    version: false
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }

    if (arg === "--version" || arg === "-v") {
      options.version = true;
      continue;
    }

    if (arg === "--since") {
      options.since = readValue(args, ++index, arg);
      continue;
    }

    if (arg === "--html") {
      options.html = readValue(args, ++index, arg);
      continue;
    }

    if (arg === "--json") {
      options.json = readValue(args, ++index, arg);
      continue;
    }

    if (arg === "--format") {
      const format = readValue(args, ++index, arg);

      if (format !== "text" && format !== "json") {
        throw new Error("--format must be text or json");
      }

      options.format = format;
      continue;
    }

    if (arg === "--module-depth") {
      options.moduleDepth = readInteger(args, ++index, arg, 0);
      continue;
    }

    if (arg === "--min-active-commits") {
      options.minActiveCommits = readInteger(args, ++index, arg, 1);
      continue;
    }

    if (arg === "--min-active-lines") {
      options.minActiveLines = readInteger(args, ++index, arg, 1);
      continue;
    }

    if (arg === "--owner-threshold") {
      options.ownerThreshold = readNumber(args, ++index, arg, 0, 1);
      continue;
    }

    if (arg === "--exclude") {
      options.exclude = [...(options.exclude ?? []), ...readList(args, ++index, arg)];
      continue;
    }

    if (arg === "--include") {
      options.include = [...(options.include ?? []), ...readList(args, ++index, arg)];
      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown option ${arg}`);
    }

    options.repoPath = resolve(arg);
  }

  return options;
}

function readValue(args: string[], index: number, flag: string): string {
  const value = args[index];

  if (!value || value.startsWith("-")) {
    throw new Error(`${flag} requires a value`);
  }

  return value;
}

function readInteger(args: string[], index: number, flag: string, min: number): number {
  const value = Number.parseInt(readValue(args, index, flag), 10);

  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${flag} must be an integer greater than or equal to ${min}`);
  }

  return value;
}

function readNumber(args: string[], index: number, flag: string, min: number, max: number): number {
  const value = Number.parseFloat(readValue(args, index, flag));

  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${flag} must be a number between ${min} and ${max}`);
  }

  return value;
}

function readList(args: string[], index: number, flag: string): string[] {
  return readValue(args, index, flag)
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function packageVersion(): string {
  const packageUrl = new URL("../package.json", import.meta.url);
  const packageJson = JSON.parse(readFileSync(packageUrl, "utf8")) as { version?: string };
  return packageJson.version ?? "0.0.0";
}

function helpText(): string {
  return `Bus Factor Map

Usage:
  bus-factor-map [repo] [options]

Options:
  --since <value>              Git history window. Default: "18 months ago"
  --html <path>                Write a static HTML report.
  --json <path>                Write JSON output.
  --format <text|json>         Print text summary or JSON. Default: text
  --module-depth <n>           Group modules by path depth. Default: 2
  --min-active-commits <n>     Commits needed to count as active. Default: 2
  --min-active-lines <n>       Changed lines needed to count as active. Default: 20
  --owner-threshold <n>        Dominant owner threshold from 0 to 1. Default: 0.75
  --include <glob>             Include only matching paths. Can be repeated or comma-separated.
  --exclude <glob>             Exclude matching paths. Can be repeated or comma-separated.
  -v, --version                Print version.
  -h, --help                   Show help.

Examples:
  bus-factor-map .
  bus-factor-map . --html bus-factor-map.html --json bus-factor-map.json
  bus-factor-map . --since "12 months ago" --exclude "fixtures/**"
`;
}
