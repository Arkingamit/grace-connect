"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, CircleCheck, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useNavigationHistory } from "@/components/ui/navigation-history-provider";
import { scoreItem } from "@/lib/fuzzy-search";
import { cn } from "@/lib/utils";

type ShelfBook = {
  id: string;
  section: string;
  name: string;
  author?: string;
  publication?: string;
  code?: string;
  state: "available" | "mine" | "unavailable" | "held";
  label: string;
  free: number;
};

type Availability = "all" | "available" | "unavailable";

const AVAILABILITY_FILTERS: { id: Availability; label: string }[] = [
  { id: "all", label: "All Books" },
  { id: "available", label: "Available Only" },
  { id: "unavailable", label: "Unavailable Only" },
];

type CatalogPayload = {
  books: ShelfBook[];
  sections: string[];
  available: number;
  loanDays: number;
  maxLoans: number;
  syncedAt?: string;
  reader?: { name: string; mobile: string } | null;
  staff?: boolean;
  canBorrow?: boolean;
  error?: string;
};

export default function LibraryPage() {
  const { goBack } = useNavigationHistory();

  const [data, setData] = useState<CatalogPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("all");
  const [availability, setAvailability] = useState<Availability>("all");
  const [bookingId, setBookingId] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/library/catalog");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not load the shelf.");
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError("Could not load the shelf.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (section === "all") return;
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [section]);

  const matchesAvailability = useCallback((book: ShelfBook) => {
    if (availability === "available") return book.state === "available";
    if (availability === "unavailable") return book.state !== "available";
    return true;
  }, [availability]);

  const queryMatches = useMemo(() => {
    const list = data?.books || [];
    const q = query.trim();
    const rows: { book: ShelfBook; score: number }[] = [];
    for (const book of list) {
      if (!matchesAvailability(book)) continue;
      if (!q) {
        rows.push({ book, score: 1 });
        continue;
      }
      const match = scoreItem(q, {
        title: book.name,
        subtitle: book.author,
        category: book.section,
        description: book.publication,
        meta: book.code ? [book.code] : [],
      });
      if (match.isMatch) rows.push({ book, score: match.score });
    }
    if (q) rows.sort((a, b) => b.score - a.score || a.book.name.localeCompare(b.book.name));
    return rows;
  }, [data?.books, matchesAvailability, query]);

  const sectionCards = useMemo(() => {
    const totals = new Map<string, { total: number; available: number }>();
    for (const { book } of queryMatches) {
      const row = totals.get(book.section) || { total: 0, available: 0 };
      row.total += 1;
      if (book.state === "available") row.available += 1;
      totals.set(book.section, row);
    }
    return [...totals.entries()]
      .map(([name, counts]) => ({ name, ...counts, unavailable: counts.total - counts.available }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [queryMatches]);

  const books = useMemo(() => {
    return queryMatches
      .filter(({ book }) => section === "all" || book.section === section)
      .map(({ book }) => book);
  }, [queryMatches, section]);

  useEffect(() => {
    if (section === "all") return;
    if (sectionCards.some((card) => card.name === section)) return;
    setSection("all");
  }, [section, sectionCards]);

  const borrow = async (bookId: string) => {
    setBookingId(bookId);
    try {
      const res = await fetch("/api/library/borrow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Could not book that title.");
        return;
      }
      toast.success(json.message || "Booked. Pick it up at the desk.");
      await load();
    } catch {
      toast.error("Could not book that title.");
    } finally {
      setBookingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-transparent pb-24 md:pb-12 text-[#3A2D27]">
      <div className="container mx-auto px-4 sm:px-6 page-back-offset pb-2">
        <div className="page-back-bar mb-2 flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" className="gap-1 px-2" onClick={() => goBack("/")}>
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>
          <Link
            href="/library/my-books"
            className="text-sm font-semibold text-[#8B2323] hover:underline"
          >
            My books
          </Link>
        </div>

        <div className="mb-5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-[#8B2323]" />
            <h1 className="text-2xl font-bold tracking-tight">Grace Library</h1>
          </div>
          <p className="mt-1 text-sm text-[#7A6150]">
            Browse the Grace North shelf, book a title, then pick it up at the desk.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-[#7A6150]">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading shelf…
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#E5D5C5] bg-white p-6 text-center">
            <p className="text-sm text-[#7A6150]">{error}</p>
            {(error.toLowerCase().includes("mobile") || error.toLowerCase().includes("email")) && (
              <p className="mt-2 text-xs text-[#A59D94]">
                Tip: add an email or mobile number on the member profile.
              </p>
            )}
            <Button className="mt-4" variant="outline" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E5D5C5] bg-white/90 p-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#7A6150]">
                <span>{data?.available ?? 0} available</span>
                <span>Up to {data?.maxLoans ?? 3} books</span>
                <span>{data?.loanDays ?? 14}-day loans</span>
              </div>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A59D94]" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search title, author, or code"
                  className="pl-9"
                />
              </div>
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Book availability">
                {AVAILABILITY_FILTERS.map((filter) => {
                  const selected = availability === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setAvailability(filter.id)}
                      className={cn(
                        "shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition",
                        selected
                          ? "border-[#8B2323] bg-[#8B2323] text-white"
                          : "border-[#E5D5C5] bg-white text-[#8B2323] hover:border-[#8B2323]",
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <section aria-labelledby="library-sections-heading" className="space-y-3">
                <div className="flex items-end justify-between gap-3 px-1">
                  <div>
                    <h2 id="library-sections-heading" className="text-lg font-bold text-[#3A2D27]">Browse sections</h2>
                    <p className="text-xs text-[#7A6150]">
                      {query.trim()
                        ? "Sections that match your search"
                        : availability === "available"
                          ? "Sections with books you can book"
                          : availability === "unavailable"
                            ? "Sections with books that are not available"
                            : "Choose a section to narrow the list below"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-[#7A6150]">{sectionCards.length} sections</span>
                </div>
                {sectionCards.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[#7A6150]">
                    {query.trim() ? "No sections match your search." : "No sections match this filter."}
                  </p>
                ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {sectionCards.map((card) => {
                    const selected = section === card.name;
                    return (
                    <button
                      key={card.name}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSection(selected ? "all" : card.name)}
                      aria-label={`${card.name}, ${card.total} books, ${card.available} available${card.unavailable ? `, ${card.unavailable} unavailable` : ""}`}
                      className={cn(
                        "group flex min-h-[140px] flex-col rounded-2xl border bg-white/95 p-4 text-left shadow-sm transition hover:border-[#CFA8A1] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2323] focus-visible:ring-offset-2 active:scale-[0.98]",
                        selected ? "border-[#8B2323] ring-2 ring-[#8B2323]" : "border-[#E5D5C5]",
                      )}
                    >
                      <span className="flex w-full items-center justify-between">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBE8E8] text-[#8B2323]">
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <ChevronRight className="h-4 w-4 text-[#BCA99A] transition group-hover:translate-x-0.5 group-hover:text-[#8B2323]" aria-hidden="true" />
                      </span>
                      <span className="mt-3 flex-1 text-sm font-semibold leading-snug text-[#3A2D27]">{card.name}</span>
                      <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#7A6150]" aria-hidden="true">
                        <span>{card.total} books</span>
                        <span className="inline-flex items-center gap-1 text-[#4A7C59]">
                          <CircleCheck className="h-3 w-3" />
                          {card.available} available
                        </span>
                        {card.unavailable > 0 && <span>{card.unavailable} unavailable</span>}
                      </span>
                    </button>
                    );
                  })}
                </div>
                )}
              </section>
              <div ref={resultsRef} className="scroll-mt-24 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold">{section === "all" ? "All books" : section}</h2>
                  <span className="text-sm text-[#7A6150]">{books.length} books</span>
                </div>
                {books.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[#7A6150]">
                    {query.trim() ? "No books match your search." : "No books in this list."}
                  </p>
                ) : books.map((book) => (
                  <div
                    key={book.id}
                    className="rounded-2xl border border-[#E5D5C5] bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A59D94]">
                          {book.section}
                          {book.code ? ` · ${book.code}` : ""}
                        </p>
                        <h2 className="mt-0.5 text-base font-bold leading-snug break-words">
                          {book.name}
                        </h2>
                        {(book.author || book.publication) && (
                          <p className="mt-1 text-sm text-[#7A6150] break-words">
                            {[book.author, book.publication].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        <p
                          className={cn(
                            "mt-2 text-xs font-semibold",
                            book.state === "available" && "text-emerald-700",
                            book.state === "mine" && "text-[#8B2323]",
                            (book.state === "held" || book.state === "unavailable") && "text-[#A59D94]",
                          )}
                        >
                          {book.label}
                        </p>
                      </div>
                      {book.state === "available" ? (
                        <Button
                          size="sm"
                          className="shrink-0"
                          disabled={bookingId === book.id}
                          onClick={() => {
                            if (!data?.canBorrow) {
                              toast.message("Get registered with your campus library staff before you can borrow.");
                              return;
                            }
                            void borrow(book.id);
                          }}
                        >
                          {bookingId === book.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Borrow"
                          )}
                        </Button>
                      ) : book.state === "mine" ? (
                        <Link href="/library/my-books">
                          <Button size="sm" variant="outline" className="shrink-0">
                            View
                          </Button>
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
          </div>
        )}
      </div>
    </div>
  );
}
