import { internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { signHmacPayload } from "./lib/hmac";

export const recordAutomationEvent = internalMutation({
  args: {
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("request_created"),
      v.literal("status_changed"),
      v.literal("overdue_reminder_sent"),
      v.literal("webhook_failed")
    ),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      eventType: args.eventType,
      message: args.message,
      createdAt: Date.now(),
    });
  },
});

export const sendBorrowWebhook = internalAction({
  args: {
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("request_created"),
      v.literal("status_changed")
    ),
    status: v.string(),
    toolName: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    actorName: v.string(),
    recipientName: v.string(),
  },
  handler: async (ctx, args) => {
    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_WEBHOOK_SECRET;

    if (!webhookUrl || !secret) {
      await ctx.runMutation(internal.notifications.recordAutomationEvent, {
        loanId: args.loanId,
        eventType: "webhook_failed",
        message:
          "Skipped n8n webhook: N8N_REQUEST_WEBHOOK_URL or N8N_WEBHOOK_SECRET not configured",
      });
      return { ok: false, skipped: true };
    }

    // Data-minimized payload: only the fields needed for notification copy.
    const payload = JSON.stringify({
      loanId: args.loanId,
      eventType: args.eventType,
      status: args.status,
      toolName: args.toolName,
      startDate: args.startDate,
      endDate: args.endDate,
      actorName: args.actorName,
      recipientName: args.recipientName,
    });

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = await signHmacPayload(secret, timestamp, payload);

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Signature": signature,
        },
        body: payload,
      });

      if (!response.ok) {
        await ctx.runMutation(internal.notifications.recordAutomationEvent, {
          loanId: args.loanId,
          eventType: "webhook_failed",
          message: `n8n webhook returned HTTP ${response.status}`,
        });
        return { ok: false, status: response.status };
      }

      return { ok: true };
    } catch (err) {
      await ctx.runMutation(internal.notifications.recordAutomationEvent, {
        loanId: args.loanId,
        eventType: "webhook_failed",
        message: `n8n webhook request error: ${err instanceof Error ? err.message : "Unknown error"}`,
      });
      return { ok: false };
    }
  },
});
