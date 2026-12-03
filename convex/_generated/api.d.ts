import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as http from "../http";
import type * as loans from "../loans";
import type * as notifications from "../notifications";
import type * as tools from "../tools";
import type * as users from "../users";

declare const fullApi: ApiFromModules<{
  http: typeof http;
  loans: typeof loans;
  notifications: typeof notifications;
  tools: typeof tools;
  users: typeof users;
}>;

export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;
