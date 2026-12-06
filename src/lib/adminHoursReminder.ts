/**
 * Why: Admin one-time hours (missed checkout) cannot restore project/slot splits.
 * Shared polite copy keeps Pay Verify, Daily Work, and the admin form consistent.
 */

export function isAdminHoursNotes(notes: unknown): boolean {
  return String(notes || '').includes('[ADMIN HOURS ENTRY');
}

export const ADMIN_HOURS_BADGE = 'Addon hours';

export const ADMIN_HOURS_SHORT_LABEL = 'Admin entry — missed checkout';

export const ADMIN_HOURS_REMINDER_TITLE = 'Hours recorded by admin';

export const ADMIN_HOURS_REMINDER_BODY =
  'Checkout was missed for this day, so an admin added the hours for pay accuracy. Project time, Lunch/Breaks, and check-out details could not be captured. Please check out before you leave each day so your projects and day summary stay complete — thank you.';

export const ADMIN_HOURS_FORM_NOTICE =
  'This saves hours only for pay. It does not add project progress, Lunch/Breaks, or a checkout time. After saving, the person will see a polite reminder to check out next time.';

/** Plain-text block for copy / WhatsApp-style daily cards. */
export function formatAdminHoursReminderForText(opts?: {
  adminReason?: string | null;
  hours?: number | null;
}): string {
  const hours =
    opts?.hours != null && Number.isFinite(Number(opts.hours))
      ? Number(opts.hours)
      : null;
  const reason = String(opts?.adminReason || '').trim();
  const lines = [
    `ℹ️ Hours source: Admin entry (missed checkout)`,
    `🕘 Start / checkout: Not recorded`,
    hours != null ? `⏱ Today's Working Hours: ${hours} Hours` : null,
    reason ? `📝 Admin note: ${reason}` : null,
    `💬 Reminder: Please check out before leaving so project hours and day details are saved automatically. Admin-added hours keep pay correct, but they cannot restore the project split from a normal checkout.`,
  ].filter(Boolean);
  return lines.join('\n');
}
