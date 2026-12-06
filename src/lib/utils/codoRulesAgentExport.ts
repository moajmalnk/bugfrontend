import { getCodoRealWorldExample } from '@/lib/codo/codoRealWorldExamples';
import { buildCodoStandardMarkdown } from '@/lib/codo/codoStandard';
import { DEVELOPER_RULES, QA_STRESS_RULES } from '@/lib/codo/complianceRules';
import {
  CODO_SOP_EXAMPLES,
  parseCodoRuleDescription,
} from '@/lib/codo/sopRuleExamples';
import type { CodoCommonRule, CodoRulePhase } from '@/services/codoRulesService';

export type CodoAgentExportId =
  | 'cursor'
  | 'claude'
  | 'copilot'
  | 'windsurf'
  | 'antigravity'
  | 'android-studio'
  | 'generic';

export type CodoAgentExportFormat = {
  id: CodoAgentExportId;
  name: string;
  shortName: string;
  description: string;
  filename: string;
  fileExtension: string;
  mimeType: string;
  targetPath: string;
  installHint: string;
  usageSteps: string[];
  accent: string;
  /** Shown on the IDE picker chip */
  badge?: string;
};

export const CODO_AGENT_EXPORT_FORMATS: CodoAgentExportFormat[] = [
  {
    id: 'cursor',
    name: 'Cursor Project Rules',
    shortName: 'Cursor',
    description:
      'Modern .mdc project rule with alwaysApply — Cursor Agent loads it on every chat and Composer run.',
    filename: 'bugricer-rules.mdc',
    fileExtension: '.mdc',
    mimeType: 'text/plain;charset=utf-8',
    targetPath: '.cursor/rules/bugricer-rules.mdc',
    installHint:
      'Cursor 0.45+ Project Rules — commit under .cursor/rules/ so the whole team inherits them.',
    usageSteps: [
      'Click **Download .mdc** (or **Copy**) for your selected BugRicer Rules.',
      'Create `.cursor/rules/` at the repo root if it is missing.',
      'Save as `bugricer-rules.mdc` inside `.cursor/rules/`.',
      'Open the project in **Cursor** — `alwaysApply: true` attaches the rule to Agent and Composer automatically.',
      'Optional: **Cursor Settings → Rules** to confirm the rule is listed and enabled.',
      'Commit `.cursor/rules/`, then finish the **IDE setup kit** below for Problems + Source Control on reload.',
    ],
    accent: 'from-slate-700 to-slate-900',
    badge: 'Recommended',
  },
  {
    id: 'claude',
    name: 'Claude Code',
    shortName: 'Claude',
    description:
      'CLAUDE.md project memory for Claude Code CLI and desktop — auto-loaded in every session.',
    filename: 'CLAUDE.md',
    fileExtension: '.md',
    mimeType: 'text/plain;charset=utf-8',
    targetPath: 'CLAUDE.md (repository root)',
    installHint:
      'Anthropic Claude Code reads CLAUDE.md from the repo root on session start.',
    usageSteps: [
      'Click **Download .md** (or **Copy**).',
      'Save as `CLAUDE.md` at the **git repository root** (same level as package.json / .git).',
      'Run `claude` (Claude Code CLI) or open the Claude Code desktop app in this folder.',
      'Start a new session so project memory reloads — existing chats may keep the old context.',
      'Optional: keep a shorter `AGENTS.md` too if other tools need it (use the AGENTS.md export).',
      'Commit `CLAUDE.md` so every engineer shares the same BugRicer Rules.',
    ],
    accent: 'from-amber-600 to-orange-700',
  },
  {
    id: 'copilot',
    name: 'GitHub Copilot',
    shortName: 'Copilot',
    description:
      'Repository custom instructions for Copilot Chat / Edits in VS Code, JetBrains, and github.com.',
    filename: 'copilot-instructions.md',
    fileExtension: '.md',
    mimeType: 'text/plain;charset=utf-8',
    targetPath: '.github/copilot-instructions.md',
    installHint:
      'GitHub Copilot custom instructions — place under .github/ and commit to the default branch.',
    usageSteps: [
      'Click **Download .md** (or **Copy**).',
      'Create `.github/` at the repo root if needed.',
      'Save as `.github/copilot-instructions.md`.',
      'Commit and push to the branch Copilot uses (usually the default branch).',
      'In **VS Code / Cursor**: Copilot Chat picks up repo instructions after reload.',
      'On **github.com**, open Copilot Chat in the repository to verify context includes the file.',
    ],
    accent: 'from-neutral-700 to-neutral-900',
  },
  {
    id: 'windsurf',
    name: 'Windsurf Cascade',
    shortName: 'Windsurf',
    description:
      'Cascade workspace rules for Windsurf — persistent coding standards for Cascade agent.',
    filename: '.windsurfrules',
    fileExtension: '.windsurfrules',
    mimeType: 'text/plain;charset=utf-8',
    targetPath: '.windsurfrules (repository root)',
    installHint:
      'Windsurf reads `.windsurfrules` from the project root for Cascade.',
    usageSteps: [
      'Click **Download** (or **Copy**).',
      'Save as `.windsurfrules` at the **repository root** (leading dot — hidden file).',
      'Open the folder in **Windsurf** and start a new Cascade conversation.',
      'Confirm Cascade responses reference BugRicer / CODO constraints.',
      'Commit `.windsurfrules` for the team.',
      'Pair with the **IDE setup kit** below if you also use VS Code–compatible Problems panel setup.',
    ],
    accent: 'from-teal-600 to-cyan-700',
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    shortName: 'Antigravity',
    description:
      'Agent instruction pack for Antigravity / agent workspaces.',
    filename: 'ANTIGRAVITY_RULES.md',
    fileExtension: '.md',
    mimeType: 'text/plain;charset=utf-8',
    targetPath: 'docs/ANTIGRAVITY_RULES.md',
    installHint:
      'Markdown instruction pack — attach as persistent workspace rules in Antigravity.',
    usageSteps: [
      'Click **Download .md** (or **Copy**).',
      'Open your **Antigravity** agent workspace or project folder.',
      'Save as `ANTIGRAVITY_RULES.md` in `docs/` or your agent rules folder.',
      'Point the agent at this file as persistent project instructions.',
      'Start a new agent session so rules reload into context.',
      'Commit the file, then follow the **IDE setup kit** (same `.vscode/` files work in Antigravity).',
    ],
    accent: 'from-sky-600 to-indigo-700',
  },
  {
    id: 'android-studio',
    name: 'Android Studio / Gemini',
    shortName: 'Android Studio',
    description:
      'AI guidelines for Android Studio Gemini and JetBrains AI Assistant.',
    filename: 'AI_GUIDELINES.md',
    fileExtension: '.md',
    mimeType: 'text/plain;charset=utf-8',
    targetPath: 'AI_GUIDELINES.md (project root)',
    installHint:
      'Attach to Studio Gemini or JetBrains AI project guidelines.',
    usageSteps: [
      'Click **Download .md** (or **Copy**).',
      'Place `AI_GUIDELINES.md` at the **root of your Android / Kotlin project**.',
      'In **Android Studio**: **Settings → Tools → Gemini** and add this file to project AI context.',
      'For **JetBrains AI Assistant**: **Settings → Tools → AI Assistant → Project Guidelines**.',
      'Reopen the IDE chat panel so Gemini reloads guidelines.',
      'Commit so mobile developers share the same BugRicer Rules.',
    ],
    accent: 'from-emerald-600 to-teal-700',
  },
  {
    id: 'generic',
    name: 'AGENTS.md (universal)',
    shortName: 'AGENTS.md',
    description:
      'Cross-tool AGENTS.md for Codex, Continue, Aider, Cursor, and any agent that reads repo instructions.',
    filename: 'AGENTS.md',
    fileExtension: '.md',
    mimeType: 'text/plain;charset=utf-8',
    targetPath: 'AGENTS.md (repository root)',
    installHint:
      'De-facto standard — many coding agents auto-read AGENTS.md on startup.',
    usageSteps: [
      'Click **Download .md** (or **Copy**).',
      'Save as `AGENTS.md` at the **git repository root**.',
      'Codex, Continue, Aider, Windsurf, and others typically load it automatically.',
      'For **Claude Code**, prefer the dedicated `CLAUDE.md` export if you use Claude heavily.',
      'For **GitHub Copilot**, also consider `.github/copilot-instructions.md`.',
      'Re-export when BugRicer Rules change.',
    ],
    accent: 'from-cyan-600 to-blue-700',
  },
];

const PHASE_LABEL: Record<CodoRulePhase, string> = {
  developer: 'Developer',
  tester: 'Tester / QA',
  project: 'Project',
};

const PHASE_ORDER: CodoRulePhase[] = ['developer', 'tester', 'project'];

/** Builtin catalog as CodoCommonRule-shaped rows (88 developer + 47 QA). */
export function getBuiltinCodoRulesForExport(): CodoCommonRule[] {
  const developer: CodoCommonRule[] = DEVELOPER_RULES.map((r) => ({
    id: r.number,
    phase: 'developer',
    rule_key: r.key,
    title: r.titleEn,
    subtitle: `Rule ${r.number}`,
    description: r.description,
    sort_order: r.number,
    is_active: true,
    created_at: '',
    updated_at: '',
  }));

  const tester: CodoCommonRule[] = QA_STRESS_RULES.map((r, i) => ({
    id: 1000 + i,
    phase: 'tester',
    rule_key: r.key,
    title: r.title,
    subtitle: `QA Stress ${i + 1}`,
    description: r.description,
    sort_order: i + 1,
    is_active: true,
    created_at: '',
    updated_at: '',
  }));

  return [...developer, ...tester];
}

function sortRules(rules: CodoCommonRule[]): CodoCommonRule[] {
  return rules.slice().sort((a, b) => {
    const pa = PHASE_ORDER.indexOf(a.phase);
    const pb = PHASE_ORDER.indexOf(b.phase);
    if (pa !== pb) return pa - pb;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.title.localeCompare(b.title);
  });
}

function groupByPhase(
  rules: CodoCommonRule[]
): Array<{ phase: CodoRulePhase; rules: CodoCommonRule[] }> {
  const sorted = sortRules(rules);
  return PHASE_ORDER.map((phase) => ({
    phase,
    rules: sorted.filter((r) => r.phase === phase),
  })).filter((g) => g.rules.length > 0);
}

function ruleBlock(rule: CodoCommonRule): string {
  const { requirement, malayalam } = parseCodoRuleDescription(rule.description || '');
  const examples = CODO_SOP_EXAMPLES[rule.rule_key];
  const realWorld = getCodoRealWorldExample(rule.rule_key);
  const lines = [`### ${rule.title.trim()}`, ''];

  if (rule.subtitle?.trim()) {
    lines.push(`*${rule.subtitle.trim()}*`, '');
  }
  lines.push(`\`${rule.rule_key}\``, '');

  if (requirement) {
    lines.push(`**Requirement:** ${requirement}`, '');
  }
  if (malayalam) {
    lines.push(`**Malayalam:** ${malayalam}`, '');
  }
  if (!requirement && !malayalam) {
    lines.push(rule.description.trim() || '_No description._', '');
  }

  if (realWorld) {
    lines.push(`**Real-world example:** ${realWorld.en}`, '');
    lines.push(`**Malayalam (real-world):** ${realWorld.ml}`, '');
  }

  if (examples?.bad) {
    lines.push('**Bad:**', '', '```', examples.bad.trim(), '```', '');
  }
  if (examples?.good) {
    const lang = examples.language || '';
    lines.push('**Good:**', '', `\`\`\`${lang}`, examples.good.trim(), '```', '');
  }

  return lines.join('\n');
}

function buildMarkdownSections(rules: CodoCommonRule[]): string {
  const groups = groupByPhase(rules);
  if (groups.length === 0) {
    return '_No active CODO rules to export._\n';
  }
  return groups
    .map((g) => {
      const body = g.rules.map(ruleBlock).join('\n');
      return `## ${PHASE_LABEL[g.phase]}\n\n${body}`;
    })
    .join('\n');
}

function stamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildCodoAgentExportContent(
  formatId: CodoAgentExportId,
  rules: CodoCommonRule[]
): string {
  const count = rules.length;
  const headerMeta = `Generated from BugRicer Rules · ${count} rule${count === 1 ? '' : 's'} · ${stamp()}`;
  const sections = `${buildCodoStandardMarkdown()}\n${buildMarkdownSections(rules)}`;

  switch (formatId) {
    case 'cursor':
      return `---
description: BugRicer Rules — engineering and QA standards (dev_rule_1–87, QA stress matrix, Definition of Done)
alwaysApply: true
---

# BugRicer Rules (Cursor)

${headerMeta}

Follow these rules when writing, reviewing, or testing code in this repository. Prefer these BugRicer Rules over generic defaults. When a rule includes Bad/Good examples, match the Good pattern.

${sections}`;

    case 'claude':
      return `# CLAUDE.md — BugRicer Rules

${headerMeta}

This file is project memory for **Claude Code**. Treat BugRicer Rules as mandatory policy for every edit, review, and test plan. Match Good examples; avoid Bad patterns.

${sections}
`;

    case 'copilot':
      return `# GitHub Copilot instructions — BugRicer Rules

${headerMeta}

These are repository custom instructions for GitHub Copilot Chat and Copilot Edits. Prefer BugRicer Rules and repository conventions over generic coding advice.

${sections}
`;

    case 'windsurf':
      return `# Windsurf Cascade rules — BugRicer Rules

${headerMeta}

Cascade must follow these BugRicer Rules for every plan, edit, and review in this workspace.

${sections}
`;

    case 'antigravity':
      return `# Antigravity Agent Rules — BugRicer Rules

${headerMeta}

You are assisting on the BugRicer codebase. Treat the following BugRicer Rules as mandatory project policy. Match Good examples; avoid Bad patterns.

${sections}

---

End of Antigravity rule pack.
`;

    case 'android-studio':
      return `# Android Studio / Gemini AI Guidelines — BugRicer Rules

${headerMeta}

Use these BugRicer Rules as persistent project instructions for Android Studio Gemini, JetBrains AI Assistant, and related IDE agents.

${sections}
`;

    case 'generic':
    default:
      return `# AGENTS.md — BugRicer Rules

${headerMeta}

These instructions apply to any agentic coding system (Claude Code, Codex, Cursor, Windsurf, Copilot, Gemini, Continue, etc.). Prefer repository conventions and these BugRicer Rules over generic defaults.

${sections}
`;
  }
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  // UTF-8 BOM helps editors and OS file handlers treat the download as plain text.
  const blob = new Blob(['\uFEFF', content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 0);
}

export function formatExportFileSize(content: string): string {
  const bytes = new Blob([content]).size;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export async function copyTextToClipboard(content: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(content);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = content;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}
