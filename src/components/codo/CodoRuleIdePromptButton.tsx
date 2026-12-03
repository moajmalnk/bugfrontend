import { toast } from '@/components/ui/use-toast';
import {
  buildCodoRuleIdePrompt,
  type CodoRuleIdePromptInput,
} from '@/lib/codo/buildCodoRuleIdePrompt';
import { cn } from '@/lib/utils';
import { Check, Sparkles } from 'lucide-react';
import { useState } from 'react';

type CodoRuleIdePromptButtonProps = {
  rule: CodoRuleIdePromptInput;
  className?: string;
  /** Compact icon-only for tight action rows. */
  variant?: 'label' | 'icon';
};

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

/**
 * Why: Developers paste one prompt into Cursor / Antigravity to find and fix
 * only this BugRicer Rules entry — no hunting for the right wording.
 */
export function CodoRuleIdePromptButton({
  rule,
  className,
  variant = 'label',
}: CodoRuleIdePromptButtonProps) {
  const [copied, setCopied] = useState(false);
  const prompt = buildCodoRuleIdePrompt(rule);
  const disabled = !prompt.trim();

  const handleCopy = async () => {
    if (disabled) return;
    try {
      await writeClipboard(prompt);
      setCopied(true);
      toast({
        title: 'Expert IDE prompt copied',
        description:
          'Paste into Cursor, Antigravity, Claude Code, or Codex — audit & fix this rule only.',
      });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy to clipboard. Try again.',
        variant: 'destructive',
      });
    }
  };

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={() => void handleCopy()}
        disabled={disabled}
        className={cn(
          'inline-flex h-8 w-8 items-center justify-center rounded-lg text-sky-600 hover:bg-sky-50 hover:text-sky-800 dark:text-sky-400 dark:hover:bg-sky-950/40 dark:hover:text-sky-200 transition-colors',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
          'disabled:opacity-50 disabled:pointer-events-none',
          className
        )}
        title={
          copied
            ? 'Copied'
            : 'Copy IDE prompt (Cursor / Antigravity) — find & fix this rule'
        }
        aria-label={
          copied
            ? 'IDE prompt copied'
            : 'Copy IDE prompt for Cursor or Antigravity'
        }
      >
        {copied ? (
          <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      disabled={disabled}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-sm transition-colors',
        copied
          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
          : 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
        'disabled:opacity-50 disabled:pointer-events-none',
        className
      )}
      title="Paste into Cursor, Antigravity, or any IDE to find and fix violations of this rule"
      aria-label="Copy IDE prompt for Cursor or Antigravity"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <Sparkles className="h-3.5 w-3.5" />
      )}
      {copied ? 'Copied' : 'Copy prompt'}
    </button>
  );
}
