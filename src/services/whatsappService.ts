
import { bugMetaTextLines } from "@/lib/bugMetaUtils";

interface WhatsAppMessageData {
  bugTitle?: string;
  bugId?: string;
  status?: string;
  priority?: string;
  description?: string;
  expectedResult?: string;
  actualResult?: string;
  reportedBy?: string;
  updatedBy?: string;
  projectName?: string;
  bugLevel?: string;
  alreadyRaised?: boolean | number | string | null;
  /** Full status journey including conversions and retests */
  statusJourneyText?: string | null;
  // For general updates
  updateTitle?: string;
  updateId?: string;
  updateType?: string;
  updateStatus?: string;
  createdBy?: string;
}

interface WhatsAppContact {
  name: string;
  phone: string;
}

export interface ProjectWhatsAppShareData {
  projectId: string;
  projectName: string;
  statusLabel?: string | null;
  description?: string | null;
  clientName?: string | null;
  technologyStack?: string | null;
  platforms?: string | null;
  frontendDomain?: string | null;
  backendDomain?: string | null;
  vercelDomain?: string | null;
  appUrlIos?: string | null;
  appUrlAndroid?: string | null;
  testflightUrl?: string | null;
  githubFrontend?: string | null;
  githubBackend?: string | null;
  createdAtLabel?: string | null;
  sharedBy?: string | null;
  sharedByRole?: string | null;
  /** Project timeline (matches Overview dates) */
  startDateLabel?: string | null;
  deadlineDateLabel?: string | null;
  /** Why: Surface overdue / due-soon / due-today on the deadline line. */
  deadlineReminderLabel?: string | null;
  deadlineReminderTone?: 'ok' | 'soon' | 'today' | 'overdue' | 'done' | 'none' | null;
  expectedPublishDateLabel?: string | null;
  testingStartDateLabel?: string | null;
  testingEndDateLabel?: string | null;
  frontendFinishDateLabel?: string | null;
  backendFinishDateLabel?: string | null;
  testerComplianceCompleteDateLabel?: string | null;
  developerComplianceCompleteDateLabel?: string | null;
  durationDaysLabel?: string | null;
  hoursNeededLabel?: string | null;
  developerHoursTakenLabel?: string | null;
  testerHoursTakenLabel?: string | null;
  /** Bug / work analytics */
  totalBugs?: number | null;
  openBugs?: number | null;
  fixedBugs?: number | null;
  updatesCount?: number | null;
  avgRiseDurationLabel?: string | null;
  avgFixDurationLabel?: string | null;
  /** Fixed bugs still waiting for a tester retest. */
  retestsPending?: number | null;
  /** Bugs created today (local calendar) — Daily QA report. */
  bugsRaisedToday?: number | null;
  /** Fixed bugs that already have a tester retest — Daily QA report. */
  bugsRetested?: number | null;
  /** When this briefing was copied. The printed slip uses its own print time. */
  copiedAtLabel?: string | null;
  /** Team */
  developers?: string[];
  testers?: string[];
  developerCount?: number | null;
  testerCount?: number | null;
  /** Compliance */
  complianceStage?: string | null;
  developerComplianceVerified?: number | null;
  developerComplianceTotal?: number | null;
  testerComplianceVerified?: number | null;
  testerComplianceTotal?: number | null;
  adminVerified?: boolean | null;
  complianceBypass?: boolean | null;
  developerComplianceCompleteAt?: string | null;
  testerComplianceCompleteAt?: string | null;
  /** Extra note for developers receiving the message */
  developerNote?: string | null;
}

class WhatsAppService {
  // Base URL for WhatsApp deep links
  private readonly WA_BASE_URL = 'https://wa.me';
  private readonly CONTACTS_STORAGE_KEY = 'whatsapp_contacts';

  // Helper method to get role-neutral URL for sharing
  private getRoleBasedUrl(path: string): string {
    // For sharing, we want role-neutral URLs that work for all users
    // The route handler will redirect to the appropriate role-based URL
    return `${window.location.origin}${path}`;
  }

  private line(label: string, value?: string | number | null): string {
    if (value === null || value === undefined) return "";
    const text = String(value).trim();
    if (!text) return "";
    return `${label} ${text}\n`;
  }

  private formatList(items?: string[], empty = "None listed"): string {
    const cleaned = (items || []).map((n) => n.trim()).filter(Boolean);
    if (cleaned.length === 0) return empty;
    return cleaned.map((n) => `• ${n}`).join("\n");
  }

  /**
   * Why: Daily QA paste for tester/developer WhatsApp groups — bug counts from
   * BugRicer; today's status/blocker/notes come from the copy-time form.
   */
  formatDailyQaReportMessage(
    data: ProjectWhatsAppShareData,
    extras?: {
      testingStatus?: string | null;
      blocker?: string | null;
      focusNext?: string | null;
    }
  ): string {
    const total = Number(data.totalBugs ?? 0);
    const open = Number(data.openBugs ?? 0);
    const fixed = Number(data.fixedBugs ?? 0);
    const raisedToday =
      data.bugsRaisedToday != null ? Number(data.bugsRaisedToday) : 0;
    const retested =
      data.bugsRetested != null
        ? Number(data.bugsRetested)
        : data.retestsPending != null
          ? Math.max(0, fixed - Number(data.retestsPending))
          : fixed;
    const retestsPending =
      data.retestsPending != null ? Number(data.retestsPending) : null;
    const fixRate =
      total > 0 ? `${Math.round((fixed / total) * 100)}%` : "N/A";

    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = now.toLocaleDateString("en-GB", { month: "long" });
    const dateLabel = `${day} ${month} ${now.getFullYear()}`;

    const statusLines = String(extras?.testingStatus || "")
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*]\s*/, "").trim())
      .filter(Boolean);
    const blocker = String(extras?.blocker || "").trim();
    const focusNext = String(extras?.focusNext || "").trim();

    let message = `📋 *Daily QA Testing Report*\n`;
    message += `*${data.projectName}*\n`;
    message += `━━━━━━━━━━━━━━━━━━━━\n`;
    message += `📅 *Date:* ${dateLabel}\n`;
    if (data.statusLabel) {
      message += `📌 *Project status:* ${data.statusLabel}\n`;
    }
    if (data.deadlineDateLabel && data.deadlineDateLabel !== "Not set") {
      message += `🗓️ *Deadline:* ${data.deadlineDateLabel}`;
      const reminder = data.deadlineReminderLabel?.trim();
      if (reminder) message += ` (${reminder})`;
      message += `\n`;
    }
    message += `\n📊 *Bug Summary*\n`;
    message += `• Bugs raised today: *${raisedToday}*\n`;
    message += `• Total bugs raised: *${total}*\n`;
    message += `• Bugs fixed: *${fixed}*\n`;
    message += `• Bugs retested: *${retested}*\n`;
    if (retestsPending != null) {
      message += `• Retests pending: *${retestsPending}*\n`;
    }
    message += `• Open bugs: *${open}*\n`;
    message += `• Fix rate: *${fixRate}*\n`;

    message += `\n🧪 *Testing Status*\n`;
    if (statusLines.length) {
      for (const line of statusLines) {
        message += `• ${line}\n`;
      }
    } else {
      message += `• Testing is in progress.\n`;
    }

    message += `\n🚫 *Blocker*\n`;
    message += blocker
      ? `• ${blocker}\n`
      : `• None reported.\n`;

    if (focusNext) {
      message += `\n🎯 *Focus / next*\n`;
      message += `• ${focusNext}\n`;
    }

    if (data.sharedBy) {
      message += `\n👤 Prepared by: ${data.sharedBy}`;
      if (data.sharedByRole) message += ` (${data.sharedByRole})`;
      message += `\n`;
    }
    message += `\n_CODO · BugRicer Daily QA_`;

    return message;
  }

  /**
   * Why: Internal "Bugs | {project}" WhatsApp groups pin a short status board
   * so testers/devs/TL/CRM see live counts without scrolling the full briefing.
   */
  formatProjectPinMessage(data: ProjectWhatsAppShareData): string {
    const projectUrl = this.getRoleBasedUrl(`/projects/${data.projectId}`);
    const groupLabel = `Bugs | ${data.projectName}`;
    const total = Number(data.totalBugs ?? 0);
    const open = Number(data.openBugs ?? 0);
    const fixed = Number(data.fixedBugs ?? 0);
    const updates = data.updatesCount != null ? Number(data.updatesCount) : null;
    const retests =
      data.retestsPending != null ? Number(data.retestsPending) : null;
    const fixRate =
      total > 0 ? `${Math.round((fixed / total) * 100)}%` : "N/A";

    let message = `📌 *PIN — ${groupLabel}*\n`;
    message += `_Internal CODO group · no client_\n\n`;
    message += `*${data.projectName}*\n`;
    message += this.line("📌 Status:", data.statusLabel);

    if (data.deadlineDateLabel && data.deadlineDateLabel !== "Not set") {
      let deadline = `🗓️ Deadline: *${data.deadlineDateLabel}*`;
      const reminder = data.deadlineReminderLabel?.trim();
      const tone = data.deadlineReminderTone;
      if (reminder && tone === "overdue") {
        deadline += `\n⚠️ *Deadline not met — ${reminder}*`;
      } else if (reminder && (tone === "today" || tone === "soon")) {
        deadline += `\n⏰ *${reminder}*`;
      }
      message += `${deadline}\n`;
    }

    if (
      data.testingStartDateLabel &&
      data.testingStartDateLabel !== "Not set"
    ) {
      message += this.line("🧪 Testing start:", data.testingStartDateLabel);
    }

    message += `\n📊 *Bugs & updates*\n`;
    message += `• Total: *${total}* · Open: *${open}* · Fixed: *${fixed}*\n`;
    message += `• Fix rate: *${fixRate}*\n`;
    if (retests != null) {
      message += `• Retests pending: *${retests}*\n`;
    }
    if (updates != null) {
      message += `• Updates published: *${updates}*\n`;
    }

    const devCount = data.developerCount ?? data.developers?.length ?? 0;
    const testerCount = data.testerCount ?? data.testers?.length ?? 0;
    message += `\n👥 *Team*\n`;
    message += `• Developers: *${devCount}* · Testers: *${testerCount}*\n`;

    const hasComplianceCounts =
      data.developerComplianceTotal != null ||
      data.testerComplianceTotal != null ||
      data.adminVerified != null;
    if (data.complianceStage || hasComplianceCounts) {
      const fraction = (verified?: number | null, totalCount?: number | null) =>
        `*${verified ?? 0}/${totalCount ?? 0}*`;
      message += `\n✅ *Compliance*\n`;
      if (data.complianceStage) {
        message += `• Stage: *${data.complianceStage}*\n`;
      }
      message += `• Dev ${fraction(
        data.developerComplianceVerified,
        data.developerComplianceTotal
      )} · Tester ${fraction(
        data.testerComplianceVerified,
        data.testerComplianceTotal
      )}\n`;
      message += `• Admin: *${data.adminVerified ? "Verified" : "Not verified"}*\n`;
    }

    if (data.sharedBy) {
      message += `\n👤 Prepared by: ${data.sharedBy}`;
      if (data.sharedByRole) message += ` (${data.sharedByRole})`;
      message += `\n`;
    }
    if (data.copiedAtLabel) {
      message += `🕒 Copied: ${data.copiedAtLabel}\n`;
    }

    message += `\n🔗 ${projectUrl}`;
    message += `\n\n_Pin in ${groupLabel} · refresh when counts/deadline change · BugRicer_`;

    return message;
  }

  /** Rich project briefing for WhatsApp (oriented to developers). */
  formatProjectShareMessage(data: ProjectWhatsAppShareData): string {
    const projectUrl = this.getRoleBasedUrl(`/projects/${data.projectId}`);
    const total = Number(data.totalBugs ?? 0);
    const open = Number(data.openBugs ?? 0);
    const fixed = Number(data.fixedBugs ?? 0);
    const fixRate =
      total > 0 ? `${Math.round((fixed / total) * 100)}%` : "N/A";

    let message = `📁 *Project Briefing — BugRicer*\n\n`;
    message += `*${data.projectName}*\n`;
    message += this.line("📌 *Status:*", data.statusLabel);
    message += this.line("🗓️ *Created:*", data.createdAtLabel);
    message += this.line("🏢 *Client:*", data.clientName);

    if (data.description?.trim()) {
      const desc =
        data.description.length > 280
          ? `${data.description.slice(0, 280)}…`
          : data.description.trim();
      message += `\n📝 *Overview*\n${desc}\n`;
    }

    const timelineLines: string[] = [];
    const pushTimeline = (label: string, value?: string | null) => {
      if (!value || value === "Not set") return;
      timelineLines.push(`• ${label}: *${value}*`);
    };
    pushTimeline("Start", data.startDateLabel);
    if (data.deadlineDateLabel && data.deadlineDateLabel !== "Not set") {
      let deadlineLine = `• Deadline: *${data.deadlineDateLabel}*`;
      const reminder = data.deadlineReminderLabel?.trim();
      const tone = data.deadlineReminderTone;
      if (reminder && tone === "overdue") {
        deadlineLine += `\n  ⚠️ *Deadline not met — ${reminder}*`;
      } else if (reminder && (tone === "today" || tone === "soon")) {
        deadlineLine += `\n  ⏰ *${reminder}*`;
      }
      timelineLines.push(deadlineLine);
    }
    pushTimeline("Expected publish", data.expectedPublishDateLabel);
    pushTimeline("Testing start", data.testingStartDateLabel);
    pushTimeline("Testing end", data.testingEndDateLabel);
    pushTimeline("Frontend finish", data.frontendFinishDateLabel);
    pushTimeline("Backend finish", data.backendFinishDateLabel);
    pushTimeline("Tester compliance complete", data.testerComplianceCompleteDateLabel);
    pushTimeline(
      "Developer compliance complete",
      data.developerComplianceCompleteDateLabel
    );
    pushTimeline("Duration", data.durationDaysLabel);
    if (data.hoursNeededLabel && data.hoursNeededLabel !== "Not set") {
      pushTimeline("Hours needed", data.hoursNeededLabel);
    }
    const devHours = data.developerHoursTakenLabel;
    const testerHours = data.testerHoursTakenLabel;
    const hasDevHours = !!devHours && devHours !== "Not set";
    const hasTesterHours = !!testerHours && testerHours !== "Not set";
    if (hasDevHours || hasTesterHours) {
      timelineLines.push(`• Developer hours taken: *${hasDevHours ? devHours : "0 hrs"}*`);
      timelineLines.push(`• Tester hours taken: *${hasTesterHours ? testerHours : "0 hrs"}*`);
    }
    if (timelineLines.length > 0) {
      message += `\n🗓️ *Timeline*\n${timelineLines.join("\n")}\n`;
    }

    message += `\n📊 *Analytics*\n`;
    message += `• Total bugs: *${total}*\n`;
    message += `• Open / in progress: *${open}*\n`;
    message += `• Fixed: *${fixed}*\n`;
    message += `• Fix rate: *${fixRate}*\n`;
    if (data.retestsPending != null) {
      message += `• Retests pending: *${data.retestsPending}*\n`;
    }
    if (data.updatesCount != null) {
      message += `• Updates published: *${data.updatesCount}*\n`;
    }
    if (data.avgRiseDurationLabel) {
      message += `• Avg. time to raise: ${data.avgRiseDurationLabel}\n`;
    }
    if (data.avgFixDurationLabel) {
      message += `• Avg. time to fix: ${data.avgFixDurationLabel}\n`;
    }

    message += `\n👥 *Team*\n`;
    message += `Developers (${data.developerCount ?? data.developers?.length ?? 0}):\n`;
    message += `${this.formatList(data.developers)}\n`;
    message += `Testers (${data.testerCount ?? data.testers?.length ?? 0}):\n`;
    message += `${this.formatList(data.testers)}\n`;

    const hasComplianceCounts =
      data.developerComplianceTotal != null ||
      data.testerComplianceTotal != null ||
      data.adminVerified != null;
    if (data.complianceStage || hasComplianceCounts) {
      const fraction = (verified?: number | null, total?: number | null) =>
        `*${verified ?? 0}/${total ?? 0}*`;
      message += `\n✅ *Compliance*\n`;
      if (data.complianceStage) {
        message += `• Stage: *${data.complianceStage}*\n`;
      }
      message += `• Developer: ${fraction(
        data.developerComplianceVerified,
        data.developerComplianceTotal
      )}\n`;
      message += `• Tester: ${fraction(
        data.testerComplianceVerified,
        data.testerComplianceTotal
      )}\n`;
      message += `• Admin: *${data.adminVerified ? "Verified" : "Not verified"}*\n`;
      if (data.developerComplianceCompleteAt) {
        message += `• Developer complete: ${data.developerComplianceCompleteAt}\n`;
      }
      if (data.testerComplianceCompleteAt) {
        message += `• Tester complete: ${data.testerComplianceCompleteAt}\n`;
      }
      if (data.complianceBypass) {
        message += `• Emergency bypass: *Authorized*\n`;
      }
    }

    const techBits = [
      data.technologyStack ? `• Stack: ${data.technologyStack}` : "",
      data.platforms ? `• Platforms: ${data.platforms}` : "",
      data.frontendDomain ? `• Frontend: ${data.frontendDomain}` : "",
      data.backendDomain ? `• Backend: ${data.backendDomain}` : "",
      data.vercelDomain ? `• Vercel: ${data.vercelDomain}` : "",
      data.appUrlIos ? `• iOS: ${data.appUrlIos}` : "",
      data.appUrlAndroid ? `• Android: ${data.appUrlAndroid}` : "",
      data.testflightUrl ? `• TestFlight: ${data.testflightUrl}` : "",
      data.githubFrontend ? `• GitHub (FE): ${data.githubFrontend}` : "",
      data.githubBackend ? `• GitHub (BE): ${data.githubBackend}` : "",
    ].filter(Boolean);

    if (techBits.length > 0) {
      message += `\n🛠️ *Technical details*\n${techBits.join("\n")}\n`;
    }

    message += `\n👨‍💻 *Note for developers*\n`;
    message +=
      data.developerNote?.trim() ||
      "Please review open bugs, prioritize high-severity items, and update fix notes after each resolution. Confirm retest readiness in BugRicer when done.";

    if (data.sharedBy) {
      message += `\n\n👤 Shared by: ${data.sharedBy}`;
      if (data.sharedByRole) message += ` (${data.sharedByRole})`;
    }
    if (data.copiedAtLabel) {
      message += `\n🕒 Copied: ${data.copiedAtLabel}`;
    }

    message += `\n\n🔗 *Open project:* ${projectUrl}`;
    message += `\n\n_Sent from BugRicer_`;

    return message;
  }

  shareProject(data: ProjectWhatsAppShareData, phoneNumber?: string): void {
    const link = this.createWhatsAppLink(
      this.formatProjectShareMessage(data),
      phoneNumber
    );
    this.openWhatsApp(link);
  }

  // Save frequently used contacts
  saveContact(contact: WhatsAppContact): void {
    try {
      const contacts = this.getContacts();
      const existingIndex = contacts.findIndex(c => c.phone === contact.phone);
      
      if (existingIndex >= 0) {
        contacts[existingIndex] = contact;
      } else {
        contacts.push(contact);
      }
      
      localStorage.setItem(this.CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    } catch (error) {
      //.error('Error saving WhatsApp contact:', error);
    }
  }

  // Get saved contacts
  getContacts(): WhatsAppContact[] {
    try {
      const stored = localStorage.getItem(this.CONTACTS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      //.error('Error loading WhatsApp contacts:', error);
      return [];
    }
  }

  // Delete a contact
  deleteContact(phone: string): void {
    try {
      const contacts = this.getContacts().filter(c => c.phone !== phone);
      localStorage.setItem(this.CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    } catch (error) {
      //.error('Error deleting WhatsApp contact:', error);
    }
  }

  // PRIVATE: Get formatted message based on type
  private getMessageForType(data: WhatsAppMessageData, type: 'new_bug' | 'status_update' | 'update_details'): string {
    switch (type) {
      case 'new_bug':
        return this.formatNewBugMessage(data);
      case 'status_update':
        return this.formatStatusUpdateMessage(data);
      case 'update_details':
        return this.formatUpdateDetailsMessage(data);
      default:
        return '';
    }
  }

  // Generate WhatsApp deep link for new bug notification
  generateNewBugLink(data: WhatsAppMessageData, phoneNumber?: string): string {
    const message = this.formatNewBugMessage(data);
    return this.createWhatsAppLink(message, phoneNumber);
  }

  // Generate WhatsApp deep link for bug status update
  generateStatusUpdateLink(data: WhatsAppMessageData, phoneNumber?: string): string {
    const message = this.formatStatusUpdateMessage(data);
    return this.createWhatsAppLink(message, phoneNumber);
  }

  // Generate WhatsApp deep link for general update
  generateUpdateDetailsLink(data: WhatsAppMessageData, phoneNumber?: string): string {
    const message = this.formatUpdateDetailsMessage(data);
    return this.createWhatsAppLink(message, phoneNumber);
  }

  // Format message for new bug notification
  private formatNewBugMessage(data: WhatsAppMessageData): string {
    const bugUrl = this.getRoleBasedUrl(`/bugs/${data.bugId}`);
    
    let message = `🐛 *New Bug Reported*\n\n`;
    message += `📋 *Title:* ${data.bugTitle}\n`;
    
    if (data.projectName) {
      message += `📁 *Project:* ${data.projectName}\n`;
    }
    
    if (data.priority) {
      const priorityEmoji = this.getPriorityEmoji(data.priority);
      message += `${priorityEmoji} *Priority:* ${data.priority.toUpperCase()}\n`;
    }
    
    if (data.reportedBy) {
      message += `👤 *Reported by:* ${data.reportedBy}\n`;
    }

    message += `\n${bugMetaTextLines({
      bug_level: data.bugLevel,
      already_raised: data.alreadyRaised,
    })}\n`;

    if (data.statusJourneyText?.trim()) {
      message += `\n${data.statusJourneyText.trim()}\n`;
    }
    
    if (data.description && data.description.length > 0) {
      const shortDescription = data.description.length > 100 
        ? data.description.substring(0, 100) + '...' 
        : data.description;
      message += `\n📝 *Description:*\n${shortDescription}\n`;
    }

    // Add Expected Result if provided
    if (data.expectedResult && data.expectedResult.trim()) {
      const shortExpected = data.expectedResult.length > 100 
        ? data.expectedResult.substring(0, 100) + '...' 
        : data.expectedResult;
      message += `\n✅ *Expected Result:*\n${shortExpected}\n`;
    }

    // Add Actual Result if provided
    if (data.actualResult && data.actualResult.trim()) {
      const shortActual = data.actualResult.length > 100 
        ? data.actualResult.substring(0, 100) + '...' 
        : data.actualResult;
      message += `\n❌ *Actual Result:*\n${shortActual}\n`;
    }
    
    message += `\n🔗 *View Bug:* ${bugUrl}`;
    message += `\n\n_Sent from BugRicer 🚀_`;
    
    return message;
  }

  // Format message for status update notification
  private formatStatusUpdateMessage(data: WhatsAppMessageData): string {
    const bugUrl = this.getRoleBasedUrl(`/bugs/${data.bugId}`);
    const statusEmoji = this.getStatusEmoji(data.status || '');
    
    let message = `${statusEmoji} *Bug Status Updated*\n\n`;
    message += `📋 *Title:* ${data.bugTitle}\n`;
    const statusLabels: Record<string, string> = {
      pending: 'Pending',
      in_progress: 'In Progress',
      fixed: 'Fixed',
      declined: 'Declined',
      rejected: 'Rejected',
      duplicate: 'Duplicate',
    };
    const statusKey = (data.status || '').toLowerCase();
    const statusLabel = statusLabels[statusKey] || statusKey.replace(/_/g, ' ');
    message += `🔄 *New Status:* ${statusLabel}\n`;
    
    if (data.priority) {
      const priorityEmoji = this.getPriorityEmoji(data.priority);
      message += `${priorityEmoji} *Priority:* ${data.priority.toUpperCase()}\n`;
    }
    
    if (data.updatedBy) {
      message += `👤 *Updated by:* ${data.updatedBy}\n`;
    }

    if (data.bugLevel || data.alreadyRaised) {
      message += `\n${bugMetaTextLines({
        bug_level: data.bugLevel,
        already_raised: data.alreadyRaised,
      })}\n`;
    }

    if (data.statusJourneyText?.trim()) {
      message += `\n${data.statusJourneyText.trim()}\n`;
    }
    
    message += `\n🔗 *View Bug:* ${bugUrl}`;
    message += `\n\n_Sent from BugRicer 🚀_`;
    
    return message;
  }

  // Format message for a general update
  private formatUpdateDetailsMessage(data: WhatsAppMessageData): string {
    const updateUrl = this.getRoleBasedUrl(`/updates/${data.updateId}`);
    
    let message = `📣 *New Update Published*\n\n`;
    message += `📋 *Title:* ${data.updateTitle}\n`;
    
    if (data.projectName) {
      message += `📁 *Project:* ${data.projectName}\n`;
    }
    
    if (data.updateType) {
      message += `🔧 *Type:* ${data.updateType.charAt(0).toUpperCase() + data.updateType.slice(1)}\n`;
    }

    if (data.updateStatus) {
      message += `📊 *Status:* ${data.updateStatus.charAt(0).toUpperCase() + data.updateStatus.slice(1)}\n`;
    }
    
    if (data.createdBy) {
      message += `👤 *Published by:* ${data.createdBy}\n`;
    }
    
    if (data.description && data.description.length > 0) {
      const shortDescription = data.description.length > 100 
        ? data.description.substring(0, 100) + '...' 
        : data.description;
      message += `\n📝 *Description:*\n${shortDescription}\n`;
    }
    
    message += `\n🔗 *View Update:* ${updateUrl}`;
    message += `\n\n_Sent from BugRicer 🚀_`;
    
    return message;
  }

  // Create WhatsApp deep link for app
  private createWhatsAppLink(message: string, phoneNumber?: string): string {
    const encodedMessage = encodeURIComponent(message);
    
    if (phoneNumber) {
      // Remove any non-numeric characters from phone number
      const cleanPhone = phoneNumber.replace(/\D/g, '');
      return `${this.WA_BASE_URL}/${cleanPhone}?text=${encodedMessage}`;
    } else {
      // Open WhatsApp without specific contact (user can choose)
      return `${this.WA_BASE_URL}/?text=${encodedMessage}`;
    }
  }

  // Create WhatsApp deep link for web
  private createWhatsAppWebLink(message: string, phoneNumber?: string): string {
    const encodedMessage = encodeURIComponent(message);
    let url = 'https://web.whatsapp.com/send';

    if (phoneNumber) {
        const cleanPhone = phoneNumber.replace(/\D/g, '');
        url += `?phone=${cleanPhone}&text=${encodedMessage}`;
    } else {
        url += `?text=${encodedMessage}`;
    }
    return url;
  }

  // Get emoji for bug priority
  private getPriorityEmoji(priority: string): string {
    switch (priority.toLowerCase()) {
      case 'high':
        return '🔴';
      case 'medium':
        return '🟡';
      case 'low':
        return '🟢';
      default:
        return '⚪';
    }
  }

  // Get emoji for bug status
  private getStatusEmoji(status: string): string {
    switch (status.toLowerCase()) {
      case 'fixed':
        return '✅';
      case 'in_progress':
        return '🔄';
      case 'pending':
        return '⏳';
      case 'declined':
        return '❌';
      case 'rejected':
        return '🚫';
      case 'duplicate':
        return '🔁';
      default:
        return '📝';
    }
  }

  // Open WhatsApp with pre-filled message
  openWhatsApp(link: string): void {
    window.open(link, '_blank', 'noopener,noreferrer');
  }

  // Share new bug via WhatsApp
  shareNewBug(data: WhatsAppMessageData, phoneNumber?: string): void {
    const link = this.getShareableLink(data, 'new_bug', phoneNumber);
    this.openWhatsApp(link);
  }

  // Share status update via WhatsApp
  shareStatusUpdate(data: WhatsAppMessageData, phoneNumber?: string): void {
    const link = this.getShareableLink(data, 'status_update', phoneNumber);
    this.openWhatsApp(link);
  }
  
  // Share update details via WhatsApp
  shareUpdateDetails(data: WhatsAppMessageData, phoneNumber?: string): void {
    const link = this.getShareableLink(data, 'update_details', phoneNumber);
    this.openWhatsApp(link);
  }

  // Share to multiple contacts at once
  shareToMultipleContacts(data: WhatsAppMessageData, type: 'new_bug' | 'status_update' | 'update_details', contacts: WhatsAppContact[]): void {
    contacts.forEach(contact => {
      const link = this.getShareableLink(data, type, contact.phone);
      // Open with a small delay to avoid overwhelming the browser
      setTimeout(() => {
        this.openWhatsApp(link);
      }, 500);
    });
  }

  // Generate QR code for easy mobile sharing
  generateQRCode(data: WhatsAppMessageData, type: 'new_bug' | 'status_update'): string {
    const link = this.getShareableLink(data, type);
    // Using QR Server API (free)
    return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(link)}`;
  }

  // Get shareable link (for app or copying)
  getShareableLink(data: WhatsAppMessageData, type: 'new_bug' | 'status_update' | 'update_details', phoneNumber?: string): string {
    const message = this.getMessageForType(data, type);
    return this.createWhatsAppLink(message, phoneNumber);
  }

  // Get shareable web link (for opening in browser)
  getWebShareableLink(data: WhatsAppMessageData, type: 'new_bug' | 'status_update' | 'update_details', phoneNumber?: string): string {
    const message = this.getMessageForType(data, type);
    return this.createWhatsAppWebLink(message, phoneNumber);
  }

  // Auto-schedule sharing (opens links at specified intervals)
  scheduleAutoShare(data: WhatsAppMessageData, type: 'new_bug' | 'status_update' | 'update_details', contacts: WhatsAppContact[], intervalMs: number = 2000): void {
    contacts.forEach((contact, index) => {
      setTimeout(() => {
        const link = this.getShareableLink(data, type, contact.phone);
        this.openWhatsApp(link);
      }, index * intervalMs);
    });
  }
}

export const whatsappService = new WhatsAppService();
export type { WhatsAppContact, WhatsAppMessageData };
