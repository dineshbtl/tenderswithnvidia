/**
 * Activity log — appends user action records to the activity_log table.
 *
 * All writes are fire-and-forget: errors are swallowed so a logging failure
 * never breaks the main user flow.
 *
 * Usage:
 *   import { logActivity } from "../lib/activityLog";
 *   await logActivity("tender_analyzed", "tender", tender.id, { title, verdict });
 */

import { supabase } from "../supabaseClient";

export type ActivityAction =
  | "tender_analyzed"          // summary + fields extracted (auto-save triggered)
  | "eligibility_checked"      // eligibility check completed
  | "eligibility_rechecked"    // user manually re-ran eligibility
  | "tender_saved"             // user explicitly clicked Save
  | "tender_reanalyzed"        // full re-analysis from TenderDetails
  | "document_summarized"      // single document summarized in TenderDetails
  | "tender_viewed"            // tender details page opened
  | "tender_archived"          // tender moved to archive (soft delete)
  | "tender_restored"          // archived tender restored
  | "tender_deleted";          // tender permanently deleted

export interface ActivityMeta {
  title?: string;
  verdict?: string;
  file_names?: string[];
  provider?: string;
  model?: string;
  [key: string]: unknown;
}

/**
 * Logs an activity event. Never throws — errors are logged to console only.
 */
export async function logActivity(
  action: ActivityAction,
  entityType?: string,
  entityId?: string,
  metadata?: ActivityMeta,
): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    const row: Record<string, unknown> = {
      action,
      entity_type: entityType ?? null,
      entity_id: entityId ?? null,
      metadata: metadata ?? {},
      user_id: user?.id ?? null,
    };
    const { error } = await supabase.from("activity_log").insert([row]);
    if (error) {
      console.warn("[ActivityLog] Insert failed:", error.message);
    }
  } catch (e) {
    console.warn("[ActivityLog] Unexpected error:", e);
  }
}
