import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireUser } from "./lib/auth";

const categoryValidator = v.union(
  v.literal("Power Tools"),
  v.literal("Garden"),
  v.literal("Kitchen"),
  v.literal("Camping"),
  v.literal("Automotive"),
  v.literal("Other")
);

const conditionValidator = v.union(
  v.literal("Like New"),
  v.literal("Good"),
  v.literal("Fair")
);

/**
 * Public read-only query: intentionally returns ONLY tool name, category, and availability.
 * No owner IDs, names, or contact details are ever exposed to unauthenticated visitors.
 */
export const listPublicTools = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").collect();
    return tools
      .filter((t) => t.isAvailable)
      .map((t) => ({
        _id: t._id,
        name: t.name,
        category: t.category,
      }));
  },
});

export const listTools = query({
  args: {
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tools = await ctx.db.query("tools").order("desc").collect();
    const filtered =
      args.category && args.category !== "All"
        ? tools.filter((t) => t.category === args.category)
        : tools;

    return await Promise.all(
      filtered.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          ...tool,
          ownerName: owner?.name ?? "Neighbor",
          ownerTrustedLender: owner?.trustedLender ?? false,
          isMine: tool.ownerId === user._id,
        };
      })
    );
  },
});

export const listMyTools = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
  },
});

export const createTool = mutation({
  args: {
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = args.name.trim();
    const description = args.description.trim();

    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 4 || description.length > 500) {
      throw new Error("Description must be between 4 and 500 characters.");
    }

    const now = Date.now();
    return await ctx.db.insert("tools", {
      name,
      category: args.category,
      condition: args.condition,
      description,
      ownerId: user._id,
      isAvailable: true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }
    if (tool.ownerId !== user._id) {
      throw new Error("Forbidden: You can only edit your own listings.");
    }

    const name = args.name.trim();
    const description = args.description.trim();
    if (name.length < 2 || name.length > 80) {
      throw new Error("Tool name must be between 2 and 80 characters.");
    }
    if (description.length < 4 || description.length > 500) {
      throw new Error("Description must be between 4 and 500 characters.");
    }

    await ctx.db.patch(args.toolId, {
      name,
      category: args.category,
      condition: args.condition,
      description,
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});

export const deleteTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool not found.");
    }
    if (tool.ownerId !== user._id && user.role !== "admin") {
      throw new Error("Forbidden: You can only delete your own listings.");
    }

    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .collect();

    const hasApprovedLoan = activeLoans.some((l) => l.status === "approved");
    if (hasApprovedLoan && user.role !== "admin") {
      throw new Error("Cannot delete a tool while it is actively loaned out.");
    }

    for (const loan of activeLoans) {
      if (loan.status === "pending") {
        await ctx.db.patch(loan._id, {
          status: "declined",
          updatedAt: Date.now(),
        });
      }
    }

    await ctx.db.delete(args.toolId);
    return { ok: true };
  },
});
