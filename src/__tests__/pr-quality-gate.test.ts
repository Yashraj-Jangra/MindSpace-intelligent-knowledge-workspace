import { test, describe } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

interface GateResult {
  errors: string[];
  warnings: string[];
  passes: string[];
}

interface GateInput {
  headRef: string;
  author: string;
  body: string;
  labels: string[];
  changedFiles: string[];
  activeChangedFiles?: string[];
  addedLines: Array<{ file: string; line: number; content: string }>;
  totalChangedLines: number;
  whitespaceErrors: string;
}

type EvaluateFn = (input: GateInput) => GateResult;

async function loadEvaluator(): Promise<EvaluateFn> {
  const scriptPath = path.resolve(process.cwd(), ".github/scripts/pr-quality-gate.mjs");
  const mod = (await import(pathToFileURL(scriptPath).href)) as {
    evaluatePullRequest: EvaluateFn;
  };
  return mod.evaluatePullRequest;
}

function makeBaseInput(overrides: Partial<GateInput> = {}): GateInput {
  return {
    headRef: "fix/session-deleted-user",
    author: "contributor",
    body: "Fixes #6\n\n### Verification\n- Ran `npx tsc --noEmit` and `npm test`\n\n### AI Disclosure\nNo AI tools used.",
    labels: [],
    changedFiles: ["src/lib/session.ts", "src/__tests__/session.test.ts"],
    addedLines: [
      { file: "src/lib/session.ts", line: 50, content: "    if (!freshUser) return null;" },
    ],
    totalChangedLines: 24,
    whitespaceErrors: "",
    ...overrides,
  };
}

describe("pr-quality-gate", () => {
  test("passes a clean feature-branch PR with linked issue, tests, and disclosure", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const result = evaluatePullRequest(makeBaseInput());

    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    assert.ok(result.passes.length >= 4);
  });

  test("blocks PRs opened from master or main", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const masterResult = evaluatePullRequest(makeBaseInput({ headRef: "master" }));
    const mainResult = evaluatePullRequest(makeBaseInput({ headRef: "main" }));

    assert.ok(masterResult.errors.some((e) => e.includes("master")));
    assert.ok(mainResult.errors.some((e) => e.includes("main")));
  });

  test("blocks PRs with invalid branch prefix or missing linked issue", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const result = evaluatePullRequest(
      makeBaseInput({
        headRef: "my-random-branch",
        body: "Updated auth code.",
      })
    );

    assert.ok(result.errors.some((e) => e.includes("prefix pattern")));
    assert.ok(result.errors.some((e) => e.includes("Fixes #<number>")));
    assert.ok(result.warnings.some((w) => w.includes("AI / Agent Contributor Disclosure")));
    assert.ok(result.warnings.some((w) => w.includes("verification evidence")));
  });

  test("exempts dependabot PRs from linked issue and AI disclosure checks", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const result = evaluatePullRequest(
      makeBaseInput({
        headRef: "dependabot/npm_and_yarn/zod-3.24.0",
        author: "dependabot[bot]",
        body: "Bumps zod from 3.23.8 to 3.24.0.",
        changedFiles: ["package.json", "package-lock.json"],
        addedLines: [],
      })
    );

    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
  });

  test("blocks forbidden secret, env, .data, and tsbuildinfo files while allowing .env.example", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const blocked = evaluatePullRequest(
      makeBaseInput({
        changedFiles: [".env.local", ".data/users.json", "tsconfig.tsbuildinfo", "certs/server.pem"],
      })
    );
    const allowed = evaluatePullRequest(
      makeBaseInput({
        changedFiles: [".env.example"],
        addedLines: [],
      })
    );

    assert.equal(blocked.errors.length, 1);
    assert.ok(blocked.errors[0].includes(".env.local"));
    assert.ok(blocked.errors[0].includes(".data/users.json"));
    assert.ok(blocked.errors[0].includes("tsconfig.tsbuildinfo"));
    assert.ok(blocked.errors[0].includes("certs/server.pem"));
    assert.deepEqual(allowed.errors, []);
  });

  test("allows deleting a previously tracked forbidden file", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const result = evaluatePullRequest(
      makeBaseInput({
        changedFiles: [".gitignore", "tsconfig.tsbuildinfo"],
        activeChangedFiles: [".gitignore"],
        addedLines: [],
      })
    );

    assert.deepEqual(result.errors, []);
  });

  test("blocks TypeScript escape hatches and warns on any, console.log, and design violations", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const result = evaluatePullRequest(
      makeBaseInput({
        changedFiles: ["src/components/DemoCard.tsx"],
        addedLines: [
          { file: "src/components/DemoCard.tsx", line: 10, content: "// @ts-ignore" },
          { file: "src/components/DemoCard.tsx", line: 12, content: "const x: any = props;" },
          { file: "src/components/DemoCard.tsx", line: 13, content: "console.log(x);" },
          { file: "src/components/DemoCard.tsx", line: 14, content: '<div className="rounded-xl shadow-lg" />' },
        ],
        totalChangedLines: 620,
        whitespaceErrors: "src/components/DemoCard.tsx:10: trailing whitespace.",
      })
    );

    assert.ok(result.errors.some((e) => e.includes("@ts-ignore")));
    assert.ok(result.warnings.some((w) => w.includes("explicit `any`")));
    assert.ok(result.warnings.some((w) => w.includes("debug console output")));
    assert.ok(result.warnings.some((w) => w.includes("non-sharp border radius")));
    assert.ok(result.warnings.some((w) => w.includes("drop shadow utility")));
    assert.ok(result.warnings.some((w) => w.includes("without matching updates in `src/__tests__/`")));
    assert.ok(result.warnings.some((w) => w.includes("Large PR")));
    assert.ok(result.warnings.some((w) => w.includes("whitespace")));
  });

  test("does not trigger design-system warnings on non-UI comments", async () => {
    const evaluatePullRequest = await loadEvaluator();
    const result = evaluatePullRequest(
      makeBaseInput({
        addedLines: [
          { file: "src/lib/session.ts", line: 10, content: "// avoid console.log(secret) and as any here" },
        ],
      })
    );

    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
  });
});
