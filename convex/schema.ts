import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const TOOL_CATEGORIES = [
  "Power Tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Automotive",
  "Other",
] as const;

export const TOOL_CONDITIONS = ["Like New", "Good", "Fair"] as const;

export const LOAN_STATUSES = [
  "pending",
  "approved",
  "declined",
  "returned",
] as const;

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    role: v.union(v.literal("user"), v.literal("admin")),
    trustedLender: v.boolean(),
    createdAt: v.number(),
  }).index("by_clerk_id", ["clerkId"]),

  tools: defineTable({
    name: v.string(),
    category: v.union(
      v.literal("Power Tools"),
      v.literal("Garden"),
      v.literal("Kitchen"),
      v.literal("Camping"),
      v.literal("Automotive"),
      v.literal("Other")
    ),
    condition: v.union(
      v.literal("Like New"),
      v.literal("Good"),
      v.literal("Fair")
    ),
    description: v.string(),
    ownerId: v.id("users"),
    isAvailable: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("returned")
    ),
    note: v.optional(v.string()),
    lastReminderSentAt: v.optional(v.number()),
    lastReminderKey: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tool", ["toolId"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_status", ["status"]),

  automationEvents: defineTable({
    loanId: v.id("loans"),
    eventType: v.union(
      v.literal("request_created"),
      v.literal("status_changed"),
      v.literal("overdue_reminder_sent"),
      v.literal("webhook_failed")
    ),
    message: v.string(),
    idempotencyKey: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_loan", ["loanId"])
    .index("by_idempotency_key", ["idempotencyKey"]),
});
