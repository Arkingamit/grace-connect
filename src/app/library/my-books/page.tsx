"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BookMarked, ChevronLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useNavigationHistory } from "@/components/ui/navigation-history-provider";

type Loan = {
  id: number;
  book_name: string;
  book_author?: string;
  book_code?: string;
  section?: string;
  status: string;
  label: string;
  booked_at?: string;
  issued_at?: string;
  due_at?: string;
  cancel_reason?: string;
};

function formatWhen(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default function MyLibraryBooksPage() {
  const { goBack } = useNavigationHistory();

  const [active, setActive] = useState<Loan[]>([]);
  const [history, setHistory] = useState<Loan[]>([]);
  const [registered, setRegistered] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/library/my-books");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not load your books.");
        return;
      }
      setRegistered(json.registered !== false);
      setActive(json.active || []);
      setHistory(json.history || []);
    } catch {
      setError("Could not load your books.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const cancel = async (loanId: number) => {
    setCancellingId(loanId);
    try {
      const res = await fetch(`/api/library/my-books/${loanId}/cancel`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Could not cancel.");
        return;
      }
      toast.success("Booking cancelled.");
      await load();
    } catch {
      toast.error("Could not cancel.");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-transparent pb-24 md:pb-12 text-[#3A2D27]">
      <div className="container mx-auto px-4 sm:px-6 page-back-offset pb-2">
        <div className="page-back-bar mb-2 flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" className="gap-1 px-2" onClick={() => goBack("/library")}>
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>
          <Link href="/library" className="text-sm font-semibold text-[#8B2323] hover:underline">
            Shelf
          </Link>
        </div>

        <div className="mb-5 flex items-center gap-2">
          <BookMarked className="h-6 w-6 text-[#8B2323]" />
          <h1 className="text-2xl font-bold tracking-tight">My books</h1>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-[#7A6150]">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading…
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#E5D5C5] bg-white p-6 text-center">
            <p className="text-sm text-[#7A6150]">{error}</p>
            <Button className="mt-4" variant="outline" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="space-y-8">
            <section>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[#7A6150]">
                Active ({active.length})
              </h2>
              {active.length === 0 ? (
                registered ? (
                  <p className="rounded-2xl border border-dashed border-[#E5D5C5] bg-white/60 p-6 text-center text-sm text-[#7A6150]">
                    No active bookings.{" "}
                    <Link href="/library" className="font-semibold text-[#8B2323] underline">
                      Browse the shelf
                    </Link>
                  </p>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[#E5D5C5] bg-white/60 p-6 text-center">
                    <Link href="/library">
                      <Button className="rounded-full">Get enrolled to library</Button>
                    </Link>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  {active.map((loan) => (
                    <div
                      key={loan.id}
                      className="rounded-2xl border border-[#E5D5C5] bg-white p-4 shadow-sm"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A59D94]">
                        {loan.section}
                        {loan.book_code ? ` · ${loan.book_code}` : ""}
                      </p>
                      <h3 className="mt-0.5 font-bold leading-snug">{loan.book_name}</h3>
                      {loan.book_author && (
                        <p className="mt-1 text-sm text-[#7A6150]">{loan.book_author}</p>
                      )}
                      <p className="mt-2 text-xs font-semibold text-[#8B2323]">{loan.label}</p>
                      <p className="mt-1 text-xs text-[#A59D94]">
                        Selected {formatWhen(loan.booked_at)}
                        {loan.due_at ? ` · Due ${formatWhen(loan.due_at)}` : ""}
                      </p>
                      {loan.status === "reserved" && (
                        <>
                          <p className="mt-1 text-xs text-[#7A6150]">
                            You can cancel this until the library staff issues it.
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-3"
                            disabled={cancellingId === loan.id}
                            onClick={() => void cancel(loan.id)}
                          >
                            {cancellingId === loan.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              "Cancel request"
                            )}
                          </Button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-[#7A6150]">
                History
              </h2>
              {history.length === 0 ? (
                <p className="text-sm text-[#A59D94]">No past loans yet.</p>
              ) : (
                <div className="space-y-2">
                  {history.map((loan) => (
                    <div
                      key={loan.id}
                      className="rounded-xl border border-[#E5D5C5]/80 bg-[#FAF7F2] px-4 py-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium leading-snug break-words">{loan.book_name}</p>
                          <p className="mt-0.5 text-xs text-[#A59D94]">
                            {loan.label}
                            {loan.due_at ? ` · Due ${formatWhen(loan.due_at)}` : ""}
                          </p>
                          {loan.status === "lost" && (
                            <p className="mt-1 text-xs text-[#7A6150]">
                              Reported lost. This copy stays off the shelf.
                            </p>
                          )}
                          {loan.status === "cancelled" && loan.cancel_reason && (
                            <p className="mt-1 text-xs text-[#7A6150]">{loan.cancel_reason}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
