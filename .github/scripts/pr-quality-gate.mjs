import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ALLOWED_BRANCH_PATTERN = /^(feat|fix|chore|docs|style|test|refactor|perf|ci|build|swoc|dependabot)\//;
const LINKED_ISSUE_PATTERN = /\b(fix|fixes|fixed|close|closes|closed|resolve|resolves|resolved)\s+#\d+\b/i;
const FORBIDDEN_FILE_PATTERNS = [
  /^\.env($|\.)/,
  /^\.data\//,
  /\.pem$/i,
  /\.key$/i,
  /(^|\/)tsconfig\.tsbuildinfo$/,
  /\.tsbuildinfo$/,
];
const HARD_BLOCK_CODE_PATTERNS = [
  { regex: /@ts-ignore\b/, label: "@ts-ignore escape" },
  { regex: /@ts-nocheck\b/, label: "@ts-nocheck escape" },
  { regex: /@ts-expect-error\b/, label: "@ts-expect-error escape" },
];
const WARNING_CODE_PATTERNS = [
  { regex: /:\s*any\b|\bas\s+any\b/, label: "explicit `any` type" },
  { regex: /\bconsole\.(log|debug)\s*\(/, label: "debug console output" },
  { regex: /\bdebugger\s*;?/, label: "`debugger` statement" },
  { regex: /\bTODO:\s*(remove|implement later|fix later)\b/i, label: "placeholder TODO" },
];
const DESIGN_SYSTEM_WARNING_PATTERNS = [
  { regex: /\brounded-(md|lg|xl|2xl|3xl)\b/, label: "non-sharp border radius (use 0px / rounded-none)" },
  { regex: /\bshadow-(sm|md|lg|xl|2xl)\b/, label: "drop shadow utility (use 1px border #262626)" },
];
const BOT_ACTORS = new Set(["dependabot[bot]", "renovate[bot]"]);
const LARGE_PR_LINE_THRESHOLD = 500;

function isForbiddenFile(filePath) {
  if (filePath === ".env.example") return false;
  return FORBIDDEN_FILE_PATTERNS.some((pattern) => pattern.test(filePath));
}

function isSourceCodeFile(filePath) {
  return /^(src\/|server\.ts$|scripts\/)/.test(filePath) && /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(filePath);
}

function isTestFile(filePath) {
  return /^src\/__tests__\//.test(filePath);
}

function isUiFile(filePath) {
  return /^src\/(components|app)\/.*\.(tsx|jsx)$/.test(filePath);
}

function stripLineComment(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith("*") || trimmed.startsWith("/*")) return "";
  const idx = line.indexOf("//");
  return idx >= 0 && !trimmed.includes("http://") && !trimmed.includes("https://")
    ? line.slice(0, idx)
    : line;
}

function runGit(args) {
  return execFileSync("git", args, { encoding: "utf-8", maxBuffer: 20 * 1024 * 1024 });
}

function parseAddedLines(diffText) {
  const entries = [];
  let currentFile = null;
  let currentLine = 0;

  for (const rawLine of diffText.split(/\r?\n/)) {
    if (rawLine.startsWith("+++ b/")) {
      currentFile = rawLine.slice(6);
      currentLine = 0;
      continue;
    }
    if (rawLine.startsWith("+++ /dev/null")) {
      currentFile = null;
      continue;
    }
    if (rawLine.startsWith("@@ ")) {
      const match = /\+(\d+)/.exec(rawLine);
      currentLine = match ? Number.parseInt(match[1], 10) : 0;
      continue;
    }
    if (currentFile && rawLine.startsWith("+") && !rawLine.startsWith("+++")) {
      entries.push({ file: currentFile, line: currentLine, content: rawLine.slice(1) });
      currentLine += 1;
    }
  }
  return entries;
}

export function evaluatePullRequest({
  headRef,
  author,
  body,
  labels,
  changedFiles,
  activeChangedFiles = changedFiles,
  addedLines,
  totalChangedLines,
  whitespaceErrors,
}) {
  const errors = [];
  const warnings = [];
  const passes = [];
  const isBot = BOT_ACTORS.has(author);
  const labelSet = new Set(labels.map((l) => l.toLowerCase()));

  // 1. Branch naming check
  if (!headRef || headRef === "master" || headRef === "main") {
    errors.push(
      `Branch \`${headRef || "(unknown)"}\` is not allowed. Open PRs from a dedicated branch (e.g., \`fix/short-description\` or \`swoc/level1-task\`), never from your fork's \`master\` or \`main\`.`
    );
  } else if (!ALLOWED_BRANCH_PATTERN.test(headRef)) {
    errors.push(
      `Branch \`${headRef}\` does not match allowed prefix pattern \`${ALLOWED_BRANCH_PATTERN.source}\`.`
    );
  } else {
    passes.push(`Branch naming valid (\`${headRef}\`).`);
  }

  // 2. Linked issue check
  if (isBot || labelSet.has("no-issue") || labelSet.has("skip-issue")) {
    passes.push("Linked issue check skipped (bot or exempt label).");
  } else if (!LINKED_ISSUE_PATTERN.test(body || "")) {
    errors.push(
      "PR description must link an issue using `Fixes #<number>`, `Closes #<number>`, or `Resolves #<number>`."
    );
  } else {
    passes.push("Linked issue reference found.");
  }

  // 3. AI disclosure & verification evidence check (advisory warning)
  if (!isBot) {
    const hasAiDisclosure = /\b(ai\s*(tools?|assistance|disclosure)|no ai|claude|cursor|copilot|chatgpt|gemini)\b/i.test(
      body || ""
    );
    const hasVerification = /\b(tsc|typecheck|npm test|npm run build|screenshot|verified|testing)\b/i.test(
      body || ""
    );
    if (!hasAiDisclosure) {
      warnings.push("PR description does not include the AI / Agent Contributor Disclosure section from the template.");
    } else {
      passes.push("AI disclosure mentioned in PR description.");
    }
    if (!hasVerification) {
      warnings.push("PR description lacks verification evidence (e.g., `npx tsc --noEmit`, `npm test`, or screenshots).");
    } else {
      passes.push("Testing/verification notes present in PR description.");
    }
  }

  // 4. Forbidden files check (ignore deletions so untracking .tsbuildinfo/.env passes)
  const forbiddenHits = activeChangedFiles.filter(isForbiddenFile);
  if (forbiddenHits.length > 0) {
    errors.push(`Forbidden files modified or committed: ${forbiddenHits.map((f) => `\`${f}\``).join(", ")}.`);
  } else {
    passes.push("No forbidden secret, env, `.data/`, or build-cache files touched.");
  }

  // 5. Added-line code hygiene & design checks
  for (const entry of addedLines) {
    if (isSourceCodeFile(entry.file) && !isTestFile(entry.file)) {
      for (const rule of HARD_BLOCK_CODE_PATTERNS) {
        if (rule.regex.test(entry.content)) {
          errors.push(`\`${entry.file}:${entry.line}\`: disallowed ${rule.label}.`);
        }
      }
      const codeWithoutComment = stripLineComment(entry.content);
      for (const rule of WARNING_CODE_PATTERNS) {
        if (rule.regex.test(codeWithoutComment)) {
          warnings.push(`\`${entry.file}:${entry.line}\`: review ${rule.label}.`);
        }
      }
    }

    if (isUiFile(entry.file)) {
      const codeWithoutComment = stripLineComment(entry.content);
      for (const rule of DESIGN_SYSTEM_WARNING_PATTERNS) {
        if (rule.regex.test(codeWithoutComment)) {
          warnings.push(`\`${entry.file}:${entry.line}\`: ${rule.label}.`);
        }
      }
    }
  }

  // 6. Test companion check
  const touchedProdSrc = changedFiles.some(
    (f) => isSourceCodeFile(f) && !isTestFile(f) && !f.endsWith(".d.ts")
  );
  const touchedTests = changedFiles.some(isTestFile);
  if (touchedProdSrc && !touchedTests) {
    warnings.push(
      "Source files under `src/` or `server.ts` changed without matching updates in `src/__tests__/`. Confirm regression coverage is adequate."
    );
  } else if (touchedProdSrc && touchedTests) {
    passes.push("Source changes include test updates under `src/__tests__/`.");
  }

  // 7. Large PR anti-slop check
  if (totalChangedLines > LARGE_PR_LINE_THRESHOLD) {
    warnings.push(
      `Large PR (${totalChangedLines} changed lines > ${LARGE_PR_LINE_THRESHOLD}). Consider splitting into smaller, reviewable PRs.`
    );
  }

  // 8. Whitespace / EOF newline check
  if (whitespaceErrors && whitespaceErrors.trim().length > 0) {
    warnings.push("`git diff --check` reported whitespace or missing-EOF-newline issues.");
  } else {
    passes.push("`git diff --check` passed.");
  }

  return { errors, warnings, passes };
}

function main() {
  const baseSha = process.env.BASE_SHA;
  const headSha = process.env.HEAD_SHA;
  const headRef = process.env.HEAD_REF || "";
  const author = process.env.PR_AUTHOR || "";
  const body = process.env.PR_BODY || "";
  const labels = (process.env.PR_LABELS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!baseSha || !headSha) {
    console.error("BASE_SHA and HEAD_SHA environment variables are required.");
    process.exit(1);
  }

  const changedFiles = runGit(["diff", "--name-only", `${baseSha}...${headSha}`])
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const activeChangedFiles = runGit(["diff", "--name-only", "--diff-filter=ACMRT", `${baseSha}...${headSha}`])
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const diffText = runGit(["diff", "--unified=0", "--no-color", `${baseSha}...${headSha}`]);
  const addedLines = parseAddedLines(diffText);

  const numstatLines = runGit(["diff", "--numstat", `${baseSha}...${headSha}`])
    .split(/\r?\n/)
    .filter(Boolean);
  let totalChangedLines = 0;
  for (const line of numstatLines) {
    const [added, deleted] = line.split("\t");
    if (added !== "-" && deleted !== "-") {
      totalChangedLines += Number.parseInt(added, 10) + Number.parseInt(deleted, 10);
    }
  }

  let whitespaceErrors = "";
  try {
    runGit(["diff", "--check", `${baseSha}...${headSha}`]);
  } catch (err) {
    whitespaceErrors = typeof err?.stdout === "string" ? err.stdout : "whitespace error";
  }

  const result = evaluatePullRequest({
    headRef,
    author,
    body,
    labels,
    changedFiles,
    activeChangedFiles,
    addedLines,
    totalChangedLines,
    whitespaceErrors,
  });

  const summaryLines = [
    "## MindSpace PR Quality Gate",
    "",
    `**Branch:** \`${headRef}\` | **Files:** ${changedFiles.length} | **Lines Changed:** ${totalChangedLines}`,
    "",
  ];

  if (result.errors.length > 0) {
    summaryLines.push("### ❌ Blocking Issues");
    for (const msg of result.errors) summaryLines.push(`- ${msg}`);
    summaryLines.push("");
  }

  if (result.warnings.length > 0) {
    summaryLines.push("### ⚠️ Advisory Warnings");
    for (const msg of result.warnings) summaryLines.push(`- ${msg}`);
    summaryLines.push("");
  }

  if (result.passes.length > 0) {
    summaryLines.push("### ✅ Passed Checks");
    for (const msg of result.passes) summaryLines.push(`- ${msg}`);
    summaryLines.push("");
  }

  const summaryText = `${summaryLines.join("\n")}\n`;
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryText, "utf-8");
  }
  console.log(summaryText);

  for (const msg of result.warnings) {
    console.log(`::warning::${msg.replace(/[\r\n]+/g, " ")}`);
  }
  for (const msg of result.errors) {
    console.log(`::error::${msg.replace(/[\r\n]+/g, " ")}`);
  }

  if (result.errors.length > 0) {
    process.exit(1);
  }
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main();
}
