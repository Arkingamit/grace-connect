"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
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
  loanId?: number;
  loanStatus?: "reserved" | "issued";
};

type Availability = "all" | "available" | "unavailable";

const AVAILABILITY_FILTERS: { id: Availability; label: string }[] = [
  { id: "all", label: "All" },
  { id: "available", label: "Available" },
  { id: "unavailable", label: "Unavailable" },
];

function ShelfBookRow({
  book,
  open,
  showSection,
  onSelect,
  action,
}: {
  book: ShelfBook;
  open: boolean;
  showSection: boolean;
  onSelect: (id: string | null) => void;
  action: React.ReactNode;
}) {
  const titleRef = useRef<HTMLParagraphElement>(null);
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const title = titleRef.current;
    if (!title || open) return;
    setClipped(title.scrollWidth > title.clientWidth + 1);
  }, [book.name, open]);

  const details = [book.author, book.publication, showSection ? book.section : "", book.code, book.label].filter(Boolean);

  return (
    <div className="flex items-start gap-2 border-b border-[#E5D5C5] px-3 py-2.5 last:border-b-0">
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        aria-expanded={open}
        onClick={() => onSelect(open || !clipped ? null : book.id)}
      >
        <p ref={titleRef} className={cn("text-sm font-medium", open ? "break-words" : "truncate")}>
          {book.name}
        </p>
        {open ? (
          <p className="mt-1 text-xs leading-relaxed text-[#7A6150]">{details.join(" · ")}</p>
        ) : (
          <p className="truncate text-xs text-[#7A6150]">
            {[book.author, showSection ? book.section : "", book.label].filter(Boolean).join(" · ")}
          </p>
        )}
      </button>
      {action}
    </div>
  );
}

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
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [yoursOpen, setYoursOpen] = useState(false);
  const [openBookId, setOpenBookId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const res = await fetch("/api/library/catalog");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!silent) {
          setError(json.error || "Could not load the shelf.");
          setData(null);
        }
        return;
      }
      setData(json);
    } catch {
      if (!silent) {
        setError("Could not load the shelf.");
        setData(null);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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

  const mineBooks = useMemo(
    () => (data?.books || []).filter((book) => book.state === "mine"),
    [data?.books],
  );

  const cancelMine = async (loanId: number) => {
    setCancellingId(loanId);
    try {
      const res = await fetch(`/api/library/my-books/${loanId}/cancel`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Could not cancel that request.");
        return;
      }
      toast.success("Request cancelled.");
      await load(true);
    } catch {
      toast.error("Could not cancel that request.");
    } finally {
      setCancellingId(null);
    }
  };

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
      await load(true);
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

        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Library</h1>
            <p className="mt-0.5 text-xs text-[#7A6150]">
              {data ? `${data.available} available · ${data.maxLoans} at a time · ${data.loanDays} days` : "Shelf"}
            </p>
          </div>
        </div>

        {loading && !data ? (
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
          <div className="space-y-3">
            {mineBooks.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-[#E5D5C5] bg-white">
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
                  aria-expanded={yoursOpen}
                  onClick={() => setYoursOpen((open) => !open)}
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-[#8B2323]" />
                  <span className="min-w-0 flex-1 text-sm font-semibold">Your books</span>
                  <span className="rounded-full bg-[#FBE8E8] px-2 py-0.5 text-xs font-semibold text-[#8B2323]">{mineBooks.length}</span>
                  <ChevronDown className={cn("h-4 w-4 text-[#7A6150] transition", yoursOpen && "rotate-180")} />
                </button>
                {yoursOpen && (
                  <div className="divide-y divide-[#E5D5C5] border-t border-[#E5D5C5]">
                    {mineBooks.map((book) => (
                      <div key={book.id} className="flex items-center gap-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{book.name}</p>
                          <p className="truncate text-xs text-[#7A6150]">{book.label}</p>
                        </div>
                        {book.loanStatus === "reserved" && book.loanId ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 shrink-0 rounded-full px-3"
                            disabled={cancellingId === book.loanId}
                            onClick={() => void cancelMine(book.loanId as number)}
                          >
                            {cancellingId === book.loanId ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cancel"}
                          </Button>
                        ) : (
                          <Link href="/library/my-books" className="shrink-0 text-xs font-semibold text-[#8B2323]">
                            View
                          </Link>
                        )}
                      </div>
                    ))}
                    <Link href="/library/my-books" className="block px-3 py-2 text-xs font-semibold text-[#8B2323]">
                      Open my books
                    </Link>
                  </div>
                )}
              </section>
            )}

            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A59D94]" />
                <Input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    if (event.target.value.trim()) setSection("all");
                  }}
                  placeholder="Search title, author, or code"
                  className="h-10 rounded-xl border-[#E5D5C5] bg-white pl-9"
                />
              </div>
              <div className="flex gap-1.5" role="group" aria-label="Book availability">
                {AVAILABILITY_FILTERS.map((filter) => {
                  const selected = availability === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        if (filter.id === "all" && availability === "all" && section !== "all") {
                          setSection("all");
                          return;
                        }
                        setAvailability(filter.id);
                      }}
                      className={cn(
                        "h-8 rounded-full px-3 text-xs font-semibold",
                        selected ? "bg-[#8B2323] text-white" : "border border-[#E5D5C5] bg-white text-[#3A2D27]",
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {section === "all" && !query.trim() ? (
              <section className="space-y-2" aria-labelledby="library-sections-heading">
                <div className="flex items-center justify-between px-1">
                  <h2 id="library-sections-heading" className="text-sm font-semibold">Sections</h2>
                  <span className="text-xs text-[#7A6150]">{sectionCards.length}</span>
                </div>
                {sectionCards.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E5D5C5] bg-white/70 px-3 py-6 text-center text-sm text-[#7A6150]">
                    No sections match this filter.
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-[#E5D5C5] bg-white">
                    {sectionCards.map((card) => (
                      <button
                        key={card.name}
                        type="button"
                        onClick={() => setSection(card.name)}
                        className="flex w-full items-center gap-3 border-b border-[#E5D5C5] px-3 py-2.5 text-left last:border-b-0 hover:bg-[#FAF7F2]"
                      >
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{card.name}</span>
                        <span className="shrink-0 text-xs text-[#7A6150]">{card.available} free</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#BCA99A]" />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-2">
                <div className="flex items-center gap-2">
                  {section !== "all" && !query.trim() ? (
                    <button
                      type="button"
                      onClick={() => setSection("all")}
                      aria-label={`Close ${section} and show all sections`}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#E5D5C5] bg-white px-2.5 text-xs font-semibold text-[#3A2D27]">
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Sections
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{section}</span>
                      <span className="shrink-0 text-xs text-[#7A6150]">{books.length}</span>
                    </button>
                  ) : (
                    <>
                      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
                        {query.trim() ? "Results" : section}
                      </h2>
                      <span className="text-xs text-[#7A6150]">{books.length}</span>
                    </>
                  )}
                </div>
                {books.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E5D5C5] bg-white/70 px-3 py-6 text-center text-sm text-[#7A6150]">
                    {query.trim() ? "No books match your search." : "No books in this section."}
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-[#E5D5C5] bg-white">
                    {books.map((book) => (
                      <ShelfBookRow
                        key={book.id}
                        book={book}
                        open={openBookId === book.id}
                        showSection={Boolean(query.trim())}
                        onSelect={setOpenBookId}
                        action={
                          book.state === "available" ? (
                            <Button
                              size="sm"
                              className="h-8 shrink-0 rounded-full px-3"
                              disabled={bookingId === book.id}
                              onClick={() => {
                                if (!data?.canBorrow) {
                                  toast.message("Get registered with your campus library staff before you can borrow.");
                                  return;
                                }
                                void borrow(book.id);
                              }}
                            >
                              {bookingId === book.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Borrow"}
                            </Button>
                          ) : book.state === "mine" && book.loanStatus === "reserved" && book.loanId ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 shrink-0 rounded-full px-3"
                              disabled={cancellingId === book.loanId}
                              onClick={() => void cancelMine(book.loanId as number)}
                            >
                              {cancellingId === book.loanId ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cancel"}
                            </Button>
                          ) : null
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
