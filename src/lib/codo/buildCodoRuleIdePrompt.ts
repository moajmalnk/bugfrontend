import { getCodoRealWorldExample } from '@/lib/codo/codoRealWorldExamples';
import {
  CODO_SOP_EXAMPLES,
  parseCodoRuleDescription,
} from '@/lib/codo/sopRuleExamples';

export type CodoRuleIdePromptInput = {
  ruleKey: string;
  title: string;
  subtitle?: string | null;
  description: string;
};

/**
 * Why: Developers paste one expert brief into Cursor / Antigravity / Claude Code /
 * Codex. The prompt must drive a precise audit-and-fix pass for a single
 * BugRicer Rules entry — no drive-by refactors.
 */
export function buildCodoRuleIdePrompt(input: CodoRuleIdePromptInput): string {
  const { ruleKey, title, subtitle, description } = input;
  const { requirement } = parseCodoRuleDescription(description);
  const examples = CODO_SOP_EXAMPLES[ruleKey];
  const realWorld = getCodoRealWorldExample(ruleKey);
  const heading =
    subtitle && /^\s*(Rule|QA Stress)\s+\d+/i.test(subtitle)
      ? `${subtitle}: ${title}`
      : title;
  const lang = examples?.language?.trim() || 'code';
  const req =
    requirement.trim() ||
    '(No requirement text stored for this rule — infer strictly from Bad/Good.)';

  const parts: string[] = [
    `# BugRicer Rules — IDE audit & fix brief`,
    ``,
    `You are a senior engineer on this repository. Your job is a **single-rule compliance pass**: find real violations of the BugRicer Rule below and fix only those. Prefer surgical diffs over rewrites. If the codebase already complies, say so and stop.`,
    ``,
    `## Rule under audit`,
    `| Field | Value |`,
    `| --- | --- |`,
    `| Key | \`${ruleKey}\` |`,
    `| Title | ${heading} |`,
    `| Catalog | BugRicer Rules (production standard) |`,
    ``,
    `## Enforceable requirement`,
    req,
  ];

  if (realWorld?.en?.trim()) {
    parts.push(
      ``,
      `## Production failure this rule prevents`,
      realWorld.en.trim(),
      ``,
      `Treat this scenario as the acceptance test: after your fix, that failure mode must be impossible without a hard refresh or other workaround.`
    );
  }

  if (examples?.bad?.trim()) {
    parts.push(
      ``,
      `## Rejected pattern (anti-pattern)`,
      `Code that matches this smell — even with different names — is a violation:`,
      '```' + lang,
      examples.bad.trim(),
      '```'
    );
  }

  if (examples?.good?.trim()) {
    parts.push(
      ``,
      `## Required pattern (intent to match)`,
      `Implement the **intent** of this pattern in the project’s existing style, stack, and abstractions. Do not paste it blindly if a local equivalent already exists:`,
      '```' + lang,
      examples.good.trim(),
      '```'
    );
  }

  parts.push(
    ``,
    `## Execution protocol`,
    `1. **Discover** — Search the open project for the same smell as the requirement and anti-pattern (forms, modals, drawers, dialogs, wizards, create/edit flows, list→detail editors, and equivalent surfaces). Use the codebase search tools; do not guess from memory.`,
    `2. **Confirm** — For each candidate, verify it is a true violation of *this* rule (not a related style preference). Skip already-correct code.`,
    `3. **Fix** — Apply the minimum change that satisfies the requirement and good pattern. Reset/cleanup must be explicit (close, unmount, cancel, success) so the next open never inherits prior values.`,
    `4. **Verify locally** — Mentally or via tests: open record A → edit → close → open record B; only B’s values load. Submit/cancel/reset paths leave no leaked state.`,
    `5. **Stop conditions** — If no violations exist, report that clearly. Do not invent drive-by cleanups, renames, dependency upgrades, or unrelated refactors.`,
    ``,
    `## Hard constraints`,
    `- Scope: **only** \`${ruleKey}\` / ${heading}.`,
    `- No security regressions; no weakening of auth, validation, or sanitization.`,
    `- No symptom workarounds: no \`setTimeout\` “fixes”, forced reloads, hard-refresh instructions, fake placeholder business data, or duplicate API calls to “paper over” state bugs.`,
    `- Preserve existing product behavior except where it violates this rule.`,
    `- Match project conventions (naming, state libraries, modal patterns) already in use.`,
    ``,
    `## Deliverable`,
    `When finished, respond with:`,
    `1. **Verdict** — \`COMPLIANT\` (no changes) or \`FIXED\` (N files).`,
    `2. **Findings** — Brief list of violations found (file + one-line smell), or “none”.`,
    `3. **Changes** — Files touched and how each now satisfies the requirement (or “none”).`,
    `4. **Residual risk** — Any surfaces you could not fully verify (optional, short).`,
    ``,
    `Begin the audit now on the open workspace.`
  );

  return parts.join('\n');
}
