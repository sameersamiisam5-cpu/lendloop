"use client";

import { SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Wrench, ShieldCheck, ArrowRight } from "lucide-react";

export function PublicToolBoard() {
  const isConvexConfigured = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);
  const tools = useQuery(
    api.tools.listPublicTools,
    isConvexConfigured ? {} : "skip"
  );

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight">LendLoop</span>
          </div>
          <SignInButton mode="modal">
            <button className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-800 cursor-pointer">
              Sign in to lend or borrow
              <ArrowRight className="h-4 w-4" />
            </button>
          </SignInButton>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <section className="mb-10 rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 mb-4">
            <ShieldCheck className="h-3.5 w-3.5" />
            Neighborhood Tool Library
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
            Borrow what you need. Lend what you don&apos;t.
          </h1>
          <p className="mt-3 max-w-2xl text-base text-stone-600">
            Browse tools currently available in your neighborhood. Sign in to
            view conditions, request borrow dates, or list your own tools.
          </p>
          <div className="mt-6">
            <SignInButton mode="modal">
              <button className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-stone-800 cursor-pointer">
                Sign in to lend or borrow
                <ArrowRight className="h-4 w-4" />
              </button>
            </SignInButton>
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-stone-900">
              Available Tools
            </h2>
            <span className="text-xs text-stone-500">
              Name &amp; category only — owner details stay private
            </span>
          </div>

          {!isConvexConfigured ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              Convex is not connected yet. Set{" "}
              <code className="font-mono font-semibold">
                NEXT_PUBLIC_CONVEX_URL
              </code>{" "}
              and run <code className="font-mono font-semibold">npx convex dev</code>{" "}
              to load live neighborhood listings.
            </div>
          ) : tools === undefined ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-xl border border-stone-200 bg-white"
                />
              ))}
            </div>
          ) : tools.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
              No available tools listed yet. Sign in to add the first tool!
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => (
                <div
                  key={tool._id}
                  className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <span className="inline-block rounded-md bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                      {tool.category}
                    </span>
                    <h3 className="mt-2.5 text-base font-semibold text-stone-900">
                      {tool.name}
                    </h3>
                  </div>
                  <p className="mt-3 text-xs font-medium text-emerald-700">
                    Available to borrow
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
