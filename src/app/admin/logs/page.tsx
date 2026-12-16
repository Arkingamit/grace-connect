"use client";

import { useEffect, useState } from "react";
import { ScrollText, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ActivityLogRow = {
  id: string;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityTitle: string;
  campusName: string;
  createdAt: string;
};

const ACTIONS = ["CREATE", "UPDATE", "DELETE", "PUBLISH", "APPROVE", "REJECT", "ROLE_CHANGE"] as const;
const ENTITIES = [
  "event",
  "announcement",
  "note",
  "sermon",
  "worship_video",
  "gallery",
  "prayer",
  "attendance_session",
  "attendance_record",
  "user",
  "campus",
  "group",
  "verse",
  "system_settings",
  "other",
] as const;

const ACTION_LABEL: Record<string, string> = {
  CREATE: "Created",
  UPDATE: "Updated",
  DELETE: "Deleted",
  PUBLISH: "Published",
  APPROVE: "Approved",
  REJECT: "Rejected",
  ROLE_CHANGE: "Changed role",
};

const ENTITY_LABEL: Record<string, string> = {
  event: "Event",
  announcement: "Announcement",
  note: "Note",
  sermon: "Sermon",
  worship_video: "Worship video",
  gallery: "Gallery",
  prayer: "Prayer",
  attendance_session: "Attendance",
  attendance_record: "Attendance record",
  user: "Member",
  campus: "Campus",
  group: "Group",
  verse: "Daily verse",
  system_settings: "Settings",
  other: "Other",
};

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("all");
  const [entityType, setEntityType] = useState("all");

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ limit: "200" });
    if (action !== "all") params.set("action", action);
    if (entityType !== "all") params.set("entityType", entityType);
    if (query) params.set("q", query);

    fetch(`/api/admin/activity-logs?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load activity logs");
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setLogs(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load activity logs.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [action, entityType, query]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <ScrollText className="h-7 w-7 text-[#8B2323]" />
          Activity Logs
        </h1>
        <p className="mt-1 text-muted-foreground">What staff changed, and when.</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by person or title"
            className="pl-9"
          />
        </div>
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger className="sm:w-44">
            <SelectValue placeholder="Action" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actions</SelectItem>
            {ACTIONS.map((item) => (
              <SelectItem key={item} value={item}>{ACTION_LABEL[item]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={entityType} onValueChange={setEntityType}>
          <SelectTrigger className="sm:w-48">
            <SelectValue placeholder="Area" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All areas</SelectItem>
            {ENTITIES.map((item) => (
              <SelectItem key={item} value={item}>{ENTITY_LABEL[item]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading logs…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && logs.length === 0 && (
        <p className="rounded-2xl border border-[#E5D5C5] bg-white px-4 py-8 text-center text-sm text-muted-foreground">
          No activity yet.
        </p>
      )}

      <div className="space-y-2">
        {logs.map((log) => (
          <article key={log.id} className="rounded-2xl border border-[#E5D5C5] bg-white px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-semibold text-[#1A202C]">
                {ACTION_LABEL[log.action] || log.action} {ENTITY_LABEL[log.entityType] || log.entityType}
              </p>
              <p className="text-xs text-muted-foreground">{formatWhen(log.createdAt)}</p>
            </div>
            <p className="mt-1 text-sm text-[#1A202C]">{log.entityTitle}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {log.userName}
              {log.userRole ? ` · ${log.userRole.replace(/_/g, " ")}` : ""}
              {log.campusName ? ` · ${log.campusName}` : ""}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
