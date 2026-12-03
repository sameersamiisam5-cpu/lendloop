import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { requireAdmin, requireUser } from "./lib/auth";
import { Doc } from "./_generated/dataModel";

async function enrichLoan(
  ctx: { db: any },
  loan: Doc<"loans">
) {
  const [tool, owner, borrower, events] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.ownerId),
    ctx.db.get(loan.borrowerId),
    ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q: any) => q.eq("loanId", loan._id))
      .order("desc")
      .take(5),
  ]);

  return {
    ...loan,
    toolName: tool?.name ?? "Removed Tool",
    toolCategory: tool?.category ?? "Other",
    ownerName: owner?.name ?? "Neighbor",
    ownerTrustedLender: owner?.trustedLender ?? false,
    borrowerName: borrower?.name ?? "Neighbor",
    recentAutomation: events,
  };
}

export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }
    if (tool.ownerId === user._id) {
      throw new Error("You cannot request to borrow your own tool.");
    }
    if (!tool.isAvailable) {
      throw new Error("This tool is currently loaned out.");
    }
    if (!args.startDate || !args.endDate || args.startDate > args.endDate) {
      throw new Error("End date must be on or after start date.");
    }

    const existingPending = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    if (
      existingPending.some(
        (l) => l.toolId === args.toolId && l.status === "pending"
      )
    ) {
      throw new Error("You already have a pending request for this tool.");
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: args.toolId,
      ownerId: tool.ownerId,
      borrowerId: user._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      note: args.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("automationEvents", {
      loanId,
      eventType: "request_created",
      message: "Borrow request queued for n8n owner notification",
      createdAt: now,
    });

    const owner = await ctx.db.get(tool.ownerId);

    await ctx.scheduler.runAfter(0, internal.notifications.sendBorrowWebhook, {
      loanId,
      eventType: "request_created",
      status: "pending",
      toolName: tool.name,
      startDate: args.startDate,
      endDate: args.endDate,
      actorName: user.name,
      recipientName: owner?.name ?? "Tool Owner",
    });

    return loanId;
  },
});

export const updateLoanStatus = mutation({
  args: {
    loanId: v.id("loans"),
    action: v.union(
      v.literal("approve"),
      v.literal("decline"),
      v.literal("returned")
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan request not found.");
    }

    // Strict RBAC: only the tool owner can approve, decline, or mark a loan returned.
    if (loan.ownerId !== user._id) {
      throw new Error(
        "Forbidden: Only the tool owner can act on requests for their tool."
      );
    }

    const tool = await ctx.db.get(loan.toolId);
    if (!tool) {
      throw new Error("Associated tool no longer exists.");
    }

    let nextStatus: "approved" | "declined" | "returned";
    const now = Date.now();

    if (args.action === "approve") {
      if (loan.status !== "pending") {
        throw new Error("Only pending requests can be approved.");
      }
      if (!tool.isAvailable) {
        throw new Error("Tool is already marked as loaned out.");
      }
      nextStatus = "approved";
      await ctx.db.patch(tool._id, { isAvailable: false, updatedAt: now });
    } else if (args.action === "decline") {
      if (loan.status !== "pending") {
        throw new Error("Only pending requests can be declined.");
      }
      nextStatus = "declined";
    } else {
      if (loan.status !== "approved") {
        throw new Error("Only approved loans can be marked as returned.");
      }
      nextStatus = "returned";
      await ctx.db.patch(tool._id, { isAvailable: true, updatedAt: now });
    }

    await ctx.db.patch(loan._id, {
      status: nextStatus,
      updatedAt: now,
    });

    await ctx.db.insert("automationEvents", {
      loanId: loan._id,
      eventType: "status_changed",
      message: `Status changed to ${nextStatus}; n8n notification triggered`,
      createdAt: now,
    });

    const borrower = await ctx.db.get(loan.borrowerId);

    await ctx.scheduler.runAfter(0, internal.notifications.sendBorrowWebhook, {
      loanId: loan._id,
      eventType: "status_changed",
      status: nextStatus,
      toolName: tool.name,
      startDate: loan.startDate,
      endDate: loan.endDate,
      actorName: user.name,
      recipientName: borrower?.name ?? "Borrower",
    });

    return { ok: true, status: nextStatus };
  },
});

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .collect();

    return await Promise.all(loans.map((l) => enrichLoan(ctx, l)));
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();

    return await Promise.all(loans.map((l) => enrichLoan(ctx, l)));
  },
});

export const listAllLoansAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").collect();
    return await Promise.all(loans.map((l) => enrichLoan(ctx, l)));
  },
});

export const getOverdueLoansInternal = internalQuery({
  args: {
    asOfDate: v.string(),
  },
  handler: async (ctx, args) => {
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const overdue = approvedLoans.filter((l) => l.endDate < args.asOfDate);

    return await Promise.all(
      overdue.map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId),
        ]);
        // Data minimization: return only fields required to send the reminder.
        return {
          loanId: loan._id,
          toolName: tool?.name ?? "Borrowed Tool",
          endDate: loan.endDate,
          borrowerName: borrower?.name ?? "Neighbor",
          lastReminderSentAt: loan.lastReminderSentAt ?? null,
        };
      })
    );
  },
});

export const recordReminderSentInternal = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    channel: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existingEvent = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existingEvent) {
      return {
        ok: true,
        deduplicated: true,
        eventId: existingEvent._id,
      };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan not found");
    }

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      lastReminderSentAt: now,
      lastReminderKey: args.idempotencyKey,
      updatedAt: now,
    });

    const eventId = await ctx.db.insert("automationEvents", {
      loanId: loan._id,
      eventType: "overdue_reminder_sent",
      message: `Overdue reminder sent via ${args.channel ?? "n8n"}`,
      idempotencyKey: args.idempotencyKey,
      createdAt: now,
    });

    return {
      ok: true,
      deduplicated: false,
      eventId,
    };
  },
});
