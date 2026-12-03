"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { useEffect, useState } from "react";
import {
  BadgeCheck,
  Bell,
  Calendar,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  Wrench,
  X,
} from "lucide-react";

const CATEGORIES = [
  "All",
  "Power Tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Automotive",
  "Other",
] as const;

const TOOL_CATEGORIES = CATEGORIES.filter((c) => c !== "All");
const CONDITIONS = ["Like New", "Good", "Fair"] as const;

type Tab = "browse" | "listings" | "requests" | "incoming" | "admin";

function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-amber-50 text-amber-800 border-amber-200",
    approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
    declined: "bg-rose-50 text-rose-800 border-rose-200",
    returned: "bg-stone-100 text-stone-700 border-stone-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[status] ?? "bg-stone-100 text-stone-700"
      }`}
    >
      {status}
    </span>
  );
}

export function LendLoopApp() {
  const { isAuthenticated } = useConvexAuth();
  const syncUser = useMutation(api.users.syncUser);
  const me = useQuery(api.users.me);

  const [activeTab, setActiveTab] = useState<Tab>("browse");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tool modal state (create / edit)
  const [toolModalOpen, setToolModalOpen] = useState(false);
  const [editingToolId, setEditingToolId] = useState<Id<"tools"> | null>(null);
  const [toolName, setToolName] = useState("");
  const [toolCategory, setToolCategory] =
    useState<(typeof TOOL_CATEGORIES)[number]>("Power Tools");
  const [toolCondition, setToolCondition] =
    useState<(typeof CONDITIONS)[number]>("Good");
  const [toolDescription, setToolDescription] = useState("");

  // Borrow modal state
  const [borrowTool, setBorrowTool] = useState<{
    id: Id<"tools">;
    name: string;
  } | null>(null);
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [borrowNote, setBorrowNote] = useState("");

  useEffect(() => {
    if (isAuthenticated) {
      syncUser().catch(() => {});
    }
  }, [isAuthenticated, syncUser]);

  const tools = useQuery(
    api.tools.listTools,
    me ? { category: selectedCategory } : "skip"
  );
  const myTools = useQuery(api.tools.listMyTools, me ? {} : "skip");
  const myRequests = useQuery(api.loans.listMyRequests, me ? {} : "skip");
  const incomingRequests = useQuery(
    api.loans.listIncomingRequests,
    me ? {} : "skip"
  );

  const isAdmin = me?.role === "admin";
  const allLoansAdmin = useQuery(
    api.loans.listAllLoansAdmin,
    isAdmin && activeTab === "admin" ? {} : "skip"
  );
  const allUsersAdmin = useQuery(
    api.users.listUsersAdmin,
    isAdmin && activeTab === "admin" ? {} : "skip"
  );

  const createTool = useMutation(api.tools.createTool);
  const updateTool = useMutation(api.tools.updateTool);
  const deleteTool = useMutation(api.tools.deleteTool);
  const requestBorrow = useMutation(api.loans.requestBorrow);
  const updateLoanStatus = useMutation(api.loans.updateLoanStatus);
  const setTrustedLender = useMutation(api.users.setTrustedLender);

  const openCreateModal = () => {
    setEditingToolId(null);
    setToolName("");
    setToolCategory("Power Tools");
    setToolCondition("Good");
    setToolDescription("");
    setErrorMsg(null);
    setToolModalOpen(true);
  };

  const openEditModal = (tool: {
    _id: Id<"tools">;
    name: string;
    category: (typeof TOOL_CATEGORIES)[number];
    condition: (typeof CONDITIONS)[number];
    description: string;
  }) => {
    setEditingToolId(tool._id);
    setToolName(tool.name);
    setToolCategory(tool.category);
    setToolCondition(tool.condition);
    setToolDescription(tool.description);
    setErrorMsg(null);
    setToolModalOpen(true);
  };

  const handleSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (editingToolId) {
        await updateTool({
          toolId: editingToolId,
          name: toolName,
          category: toolCategory,
          condition: toolCondition,
          description: toolDescription,
        });
      } else {
        await createTool({
          name: toolName,
          category: toolCategory,
          condition: toolCondition,
          description: toolDescription,
        });
      }
      setToolModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save tool.");
    }
  };

  const handleDeleteTool = async (toolId: Id<"tools">) => {
    setErrorMsg(null);
    try {
      await deleteTool({ toolId });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete tool."
      );
    }
  };

  const handleBorrowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!borrowTool) return;
    setErrorMsg(null);
    try {
      await requestBorrow({
        toolId: borrowTool.id,
        startDate,
        endDate,
        note: borrowNote,
      });
      setBorrowTool(null);
      setBorrowNote("");
      setActiveTab("requests");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to submit request."
      );
    }
  };

  const handleLoanAction = async (
    loanId: Id<"loans">,
    action: "approve" | "decline" | "returned"
  ) => {
    setErrorMsg(null);
    try {
      await updateLoanStatus({ loanId, action });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to update loan."
      );
    }
  };

  const pendingIncomingCount =
    incomingRequests?.filter((r) => r.status === "pending").length ?? 0;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight">LendLoop</span>
              <p className="text-xs text-stone-500">
                Borrow what you need. Lend what you don&apos;t.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {me?.trustedLender && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                <BadgeCheck className="h-3.5 w-3.5" />
                Trusted Lender
              </span>
            )}
            {isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800">
                <Shield className="h-3.5 w-3.5" />
                Admin
              </span>
            )}
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-emerald-800 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              List a Tool
            </button>
            <UserButton />
          </div>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-6">
          {(
            [
              { id: "browse", label: "Browse Tools" },
              { id: "listings", label: `My Listings (${myTools?.length ?? 0})` },
              {
                id: "requests",
                label: `My Requests (${myRequests?.length ?? 0})`,
              },
              {
                id: "incoming",
                label: `Incoming Requests${
                  pendingIncomingCount > 0 ? ` (${pendingIncomingCount})` : ""
                }`,
              },
              ...(isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                activeTab === tab.id
                  ? "border-emerald-700 text-emerald-800"
                  : "border-transparent text-stone-500 hover:text-stone-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {errorMsg && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <span>{errorMsg}</span>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-rose-600 hover:text-rose-900 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeTab === "browse" && (
          <div>
            <div className="mb-6 flex flex-wrap gap-2">
              {CATEGORIES.map((category) => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                    selectedCategory === category
                      ? "bg-stone-900 text-white"
                      : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {tools === undefined ? (
              <p className="text-sm text-stone-500">Loading tools...</p>
            ) : tools.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
                No tools found in this category.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {tools.map((tool) => (
                  <div
                    key={tool._id}
                    className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                          {tool.category}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            tool.isAvailable
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {tool.isAvailable ? "Available" : "On Loan"}
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-semibold text-stone-900">
                        {tool.name}
                      </h3>
                      <p className="mt-1 text-xs text-stone-500">
                        Condition: {tool.condition}
                      </p>
                      <p className="mt-2.5 text-sm text-stone-600">
                        {tool.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-3">
                      <div className="flex items-center gap-1.5 text-xs text-stone-600">
                        <span>Owner: {tool.ownerName}</span>
                        {tool.ownerTrustedLender && (
                          <BadgeCheck
                            className="h-4 w-4 text-emerald-600"
                            aria-label="Trusted Lender"
                          />
                        )}
                      </div>

                      {!tool.isMine && tool.isAvailable && (
                        <button
                          onClick={() =>
                            setBorrowTool({ id: tool._id, name: tool.name })
                          }
                          className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-stone-800 cursor-pointer"
                        >
                          Borrow
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "listings" && (
          <div className="space-y-3">
            {myTools === undefined ? (
              <p className="text-sm text-stone-500">Loading your listings...</p>
            ) : myTools.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
                You haven&apos;t listed any tools yet. Click{" "}
                <strong>List a Tool</strong> to share one with neighbors.
              </div>
            ) : (
              myTools.map((tool) => (
                <div
                  key={tool._id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-stone-900">
                        {tool.name}
                      </h3>
                      <span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
                        {tool.category}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          tool.isAvailable
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {tool.isAvailable ? "Available" : "On Loan"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-stone-600">
                      {tool.description} ({tool.condition})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEditModal(tool)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteTool(tool._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "requests" && (
          <div className="space-y-3">
            {myRequests === undefined ? (
              <p className="text-sm text-stone-500">Loading requests...</p>
            ) : myRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
                You haven&apos;t requested any tools yet.
              </div>
            ) : (
              myRequests.map((loan) => (
                <div
                  key={loan._id}
                  className="rounded-xl border border-stone-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-stone-900">
                        {loan.toolName}
                      </h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
                        <Calendar className="h-3.5 w-3.5" />
                        {loan.startDate} to {loan.endDate} · Owner:{" "}
                        {loan.ownerName}
                      </p>
                    </div>
                    <StatusBadge status={loan.status} />
                  </div>

                  {loan.lastReminderSentAt && (
                    <p className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                      <Bell className="h-3.5 w-3.5" />
                      Reminder sent {formatRelativeTime(loan.lastReminderSentAt)}
                    </p>
                  )}

                  {loan.recentAutomation.length > 0 && (
                    <div className="mt-3 border-t border-stone-100 pt-2.5 text-xs text-stone-500">
                      Latest automation: {loan.recentAutomation[0].message} (
                      {formatRelativeTime(loan.recentAutomation[0].createdAt)})
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "incoming" && (
          <div className="space-y-3">
            {incomingRequests === undefined ? (
              <p className="text-sm text-stone-500">
                Loading incoming requests...
              </p>
            ) : incomingRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
                No incoming borrow requests yet.
              </div>
            ) : (
              incomingRequests.map((loan) => (
                <div
                  key={loan._id}
                  className="rounded-xl border border-stone-200 bg-white p-5"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-stone-900">
                          {loan.toolName}
                        </h3>
                        <StatusBadge status={loan.status} />
                      </div>
                      <p className="mt-1 text-xs text-stone-500">
                        Requested by <strong>{loan.borrowerName}</strong> ·{" "}
                        {loan.startDate} to {loan.endDate}
                      </p>
                      {loan.note && (
                        <p className="mt-2 text-sm text-stone-600">
                          &ldquo;{loan.note}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {loan.status === "pending" && (
                        <>
                          <button
                            onClick={() =>
                              handleLoanAction(loan._id, "approve")
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            onClick={() =>
                              handleLoanAction(loan._id, "decline")
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            Decline
                          </button>
                        </>
                      )}
                      {loan.status === "approved" && (
                        <button
                          onClick={() => handleLoanAction(loan._id, "returned")}
                          className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Mark Returned
                        </button>
                      )}
                    </div>
                  </div>

                  {loan.lastReminderSentAt && (
                    <p className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                      <Bell className="h-3.5 w-3.5" />
                      Reminder sent {formatRelativeTime(loan.lastReminderSentAt)}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "admin" && isAdmin && (
          <div className="space-y-8">
            <section>
              <h2 className="mb-3 text-base font-semibold text-stone-900">
                Neighbors &amp; Trusted Lenders
              </h2>
              <div className="space-y-2">
                {allUsersAdmin?.map((u) => (
                  <div
                    key={u._id}
                    className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3"
                  >
                    <div>
                      <span className="text-sm font-medium text-stone-900">
                        {u.name}
                      </span>
                      <span className="ml-2 rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                        {u.role}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        setTrustedLender({
                          userId: u._id,
                          trustedLender: !u.trustedLender,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        u.trustedLender
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "border border-stone-200 text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <BadgeCheck className="h-3.5 w-3.5" />
                      {u.trustedLender
                        ? "Trusted Lender ✓"
                        : "Mark Trusted Lender"}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-base font-semibold text-stone-900">
                All Listings (Admin Moderation)
              </h2>
              <div className="space-y-2">
                {tools?.map((tool) => (
                  <div
                    key={tool._id}
                    className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3"
                  >
                    <div className="text-sm">
                      <strong>{tool.name}</strong> · {tool.category} · Owner:{" "}
                      {tool.ownerName}
                    </div>
                    <button
                      onClick={() => handleDeleteTool(tool._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove Listing
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-base font-semibold text-stone-900">
                All Loans ({allLoansAdmin?.length ?? 0})
              </h2>
              <div className="space-y-2">
                {allLoansAdmin?.map((loan) => (
                  <div
                    key={loan._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm"
                  >
                    <div>
                      <strong>{loan.toolName}</strong> · {loan.borrowerName} →{" "}
                      {loan.ownerName} ({loan.startDate} to {loan.endDate})
                    </div>
                    <StatusBadge status={loan.status} />
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      {toolModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSaveTool}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {editingToolId ? "Edit Tool" : "List a Tool"}
              </h2>
              <button
                type="button"
                onClick={() => setToolModalOpen(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Tool Name
                </label>
                <input
                  required
                  value={toolName}
                  onChange={(e) => setToolName(e.target.value)}
                  placeholder="DeWalt 20V Cordless Drill"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    Category
                  </label>
                  <select
                    value={toolCategory}
                    onChange={(e) =>
                      setToolCategory(
                        e.target.value as (typeof TOOL_CATEGORIES)[number]
                      )
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  >
                    {TOOL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    Condition
                  </label>
                  <select
                    value={toolCondition}
                    onChange={(e) =>
                      setToolCondition(
                        e.target.value as (typeof CONDITIONS)[number]
                      )
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Short Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={toolDescription}
                  onChange={(e) => setToolDescription(e.target.value)}
                  placeholder="Includes two charged batteries and a bit set."
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setToolModalOpen(false)}
                className="rounded-lg border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 cursor-pointer"
              >
                {editingToolId ? "Save Changes" : "Publish Tool"}
              </button>
            </div>
          </form>
        </div>
      )}

      {borrowTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleBorrowSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                Request {borrowTool.name}
              </h2>
              <button
                type="button"
                onClick={() => setBorrowTool(null)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-700">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-700">
                  Note to Neighbor (optional)
                </label>
                <textarea
                  rows={2}
                  value={borrowNote}
                  onChange={(e) => setBorrowNote(e.target.value)}
                  placeholder="Need it for a weekend shelf install."
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBorrowTool(null)}
                className="rounded-lg border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 cursor-pointer"
              >
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
