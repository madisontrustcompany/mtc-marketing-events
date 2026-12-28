"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { EventRecord, EventStats, RegistrationRecord } from "@/lib/types";
import { formatEventDateTime, formatMoney } from "@/lib/format";

export function RegistrantsView({ event }: { event: EventRecord }) {
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/registrations?event_id=${event.id}`);
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Failed to load");
        }
        if (!cancelled) {
          setRegistrations(json.registrations);
          setStats(json.stats);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [event.id]);

  const filtered = registrations.filter((r) => {
    if (!q.trim()) return true;
    const needle = q.trim().toLowerCase();
    return `${r.first_name} ${r.last_name} ${r.email}`.toLowerCase().includes(needle);
  });

  return (
    <div>
      <Link href="/admin" className="text-sm font-medium text-[#112f49] hover:underline">
        ← Back to events
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#112f49]">{event.title}</h1>
          <p className="text-sm text-slate-500">
            {formatEventDateTime(event.starts_at, event.timezone)}
          </p>
        </div>
        <a
          href={`/api/admin/registrations/export?event_id=${event.id}`}
          className="rounded-lg bg-[#112f49] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c2237]"
        >
          Export CSV
        </a>
      </div>

      {stats && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="Registered" value={stats.registered} />
          <Stat label="Paid" value={stats.paid} />
          <Stat label="Attended" value={stats.attended} />
          <Stat label="No-shows" value={stats.no_shows} />
          <Stat
            label="Revenue"
            value={formatMoney(stats.revenue_cents, event.currency)}
          />
        </div>
      )}

      <div className="mt-5">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by name or email"
          className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#16c1f3] focus:ring-2 focus:ring-[#16c1f3]/30"
        />
      </div>

      {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
      {loading && <p className="mt-4 text-sm text-slate-500">Loading registrants…</p>}

      {!loading && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Attended</th>
                <th className="px-4 py-3">Checked in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No registrants yet.
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {r.first_name} {r.last_name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.email}</td>
                  <td className="px-4 py-3 text-slate-600">{r.phone}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        r.payment_status === "paid"
                          ? "bg-emerald-100 text-emerald-800"
                          : r.payment_status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : r.payment_status === "failed"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {r.payment_status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {r.attended ? (
                      <span className="font-semibold text-emerald-700">Yes</span>
                    ) : (
                      <span className="text-slate-400">No</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {r.checked_in_at ? new Date(r.checked_in_at).toLocaleString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-center shadow-sm">
      <div className="text-xl font-bold text-[#112f49]">{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}
