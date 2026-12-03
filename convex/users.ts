import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthenticatedUser, requireAdmin } from "./lib/auth";

function isConfiguredAdmin(email: string | undefined): boolean {
  if (!email) return false;
  const raw = process.env.ADMIN_EMAILS ?? "";
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}

export const syncUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    const name =
      identity.name ??
      identity.nickname ??
      identity.email?.split("@")[0] ??
      "Neighbor";
    const email = identity.email;
    const adminByEnv = isConfiguredAdmin(email);

    if (existing) {
      const nextRole = adminByEnv ? "admin" : existing.role;
      await ctx.db.patch(existing._id, {
        name,
        ...(email ? { email } : {}),
        role: nextRole,
      });
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      name,
      email,
      role: adminByEnv ? "admin" : "user",
      trustedLender: false,
      createdAt: Date.now(),
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    return await getAuthenticatedUser(ctx);
  },
});

export const listUsersAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    return users.map((u) => ({
      _id: u._id,
      name: u.name,
      role: u.role,
      trustedLender: u.trustedLender,
      createdAt: u.createdAt,
    }));
  },
});

export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    trustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new Error("User not found");
    }
    await ctx.db.patch(args.userId, {
      trustedLender: args.trustedLender,
    });
    return { ok: true };
  },
});
