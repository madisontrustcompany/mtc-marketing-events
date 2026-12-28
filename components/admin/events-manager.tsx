"use client";

import { useState } from "react";
import Link from "next/link";
import type { EventRecord } from "@/lib/types";
import { formatEventDateTime, formatMoney } from "@/lib/format";

interface Props {
  initialEvents: EventRecord[];
}

const EMPTY_FORM = {
  slug: "",
  title: "",
  subtitle: "",
  description: "",
  location_name: "",
  location_address: "",
  starts_at: "",
  ends_at: "",
  timezone: "America/New_York",
  is_paid: false,
  price: "",
  capacity: "",
  status: "draft" as EventRecord["status"],
  checkin_pin: "",
};

type FormState = typeof EMPTY_FORM;

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // Format as local datetime-local value in UTC (to keep it simple we show UTC).
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}`;
}

function fromEvent(ev: EventRecord): FormState {
  return {
    slug: ev.slug,
    title: ev.title,
    subtitle: ev.subtitle ?? "",
    description: ev.description ?? "",
    location_name: ev.location_name ?? "",
    location_address: ev.location_address ?? "",
    starts_at: toDatetimeLocal(ev.starts_at),
    ends_at: toDatetimeLocal(ev.ends_at),
    timezone: ev.timezone,
    is_paid: ev.is_paid === 1,
    price: ev.is_paid ? String(ev.price_cents / 100) : "",
    capacity: ev.capacity != null ? String(ev.capacity) : "",
    status: ev.status,
    checkin_pin: ev.checkin_pin ?? "",
  };
}

function toPayload(form: FormState) {
  const [datePart, timePart] = form.starts_at.split("T");
  return {
    slug: form.slug.trim(),
    title: form.title.trim(),
    subtitle: form.subtitle.trim() || null,
    description: form.description.trim() || null,
    location_name: form.location_name.trim() || null,
    location_address: form.location_address.trim() || null,
    // Interpret datetime-local as UTC (server stores UTC).
    starts_at: form.starts_at ? `${datePart}T${timePart}:00Z` : "",
    ends_at: form.ends_at ? `${form.ends_at.split("T")[0]}T${form.ends_at.split("T")[1]}:00Z` : null,
    timezone: form.timezone,
    is_paid: form.is_paid ? 1 : 0,
    price_cents: form.is_paid ? Math.round(Number(form.price || "0") * 100) : 0,
    currency: "usd",
    capacity: form.capacity ? Number(form.capacity) : null,
    status: form.status,
    checkin_pin: form.checkin_pin.trim() || null,
  };
}

export function EventsManager({ initialEvents }: Props) {
  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [editing, setEditing] = useState<EventRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setCreating(true);
    setError(null);
  }

  function openEdit(ev: EventRecord) {
    setEditing(ev);
    setForm(fromEvent(ev));
    setCreating(true);
    setError(null);
  }

  function closeForm() {
    setCreating(false);
    setEditing(null);
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const payload = toPayload(form);
      const res = await fetch(
        editing ? `/api/admin/events/${editing.id}` : "/api/admin/events",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "Save failed");
        return;
      }
      // Refresh list
      const listRes = await fetch("/api/admin/events");
      const listJson = await listRes.json();
      if (listRes.ok && listJson.ok) setEvents(listJson.events);
      setCreating(false);
      setEditing(null);
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function remove(ev: EventRecord) {
    if (!confirm(`Delete "${ev.title}"? This removes all its registrations.`)) return;
    const res = await fetch(`/api/admin/events/${ev.id}`, { method: "DELETE" });
    if (res.ok) {
      setEvents((prev) => prev.filter((e) => e.id !== ev.id));
    }
  }

  const input =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#16c1f3] focus:ring-2 focus:ring-[#16c1f3]/30";

  if (creating) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#112f49]">
            {editing ? "Edit event" : "New event"}
          </h2>
          <button onClick={closeForm} className="text-sm text-slate-500 hover:underline">
            Cancel
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title *">
            <input className={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label="Slug * (URL: /events/slug)">
            <input className={input} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </Field>
          <Field label="Subtitle" wide>
            <input className={input} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
          </Field>
          <Field label="Description" wide>
            <textarea className={input} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Location name">
            <input className={input} value={form.location_name} onChange={(e) => setForm({ ...form, location_name: e.target.value })} />
          </Field>
          <Field label="Location address">
            <input className={input} value={form.location_address} onChange={(e) => setForm({ ...form, location_address: e.target.value })} />
          </Field>
          <Field label="Starts (UTC) *">
            <input type="datetime-local" className={input} value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
          </Field>
          <Field label="Ends (UTC)">
            <input type="datetime-local" className={input} value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
          </Field>
          <Field label="Timezone">
            <input className={input} value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
          </Field>
          <Field label="Status">
            <select className={input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as FormState["status"] })}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </Field>
          <Field label="Capacity (blank = unlimited)">
            <input type="number" min={0} className={input} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
          </Field>
          <Field label="Check-in PIN (shared team PIN)">
            <input className={input} value={form.checkin_pin} onChange={(e) => setForm({ ...form, checkin_pin: e.target.value })} />
          </Field>
          <Field label="Paid event?">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_paid} onChange={(e) => setForm({ ...form, is_paid: e.target.checked })} />
              This event requires payment
            </label>
          </Field>
          {form.is_paid && (
            <Field label="Price (USD)">
              <input type="number" min={0} step="0.01" className={input} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </Field>
          )}
        </div>

        {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}

        <div className="mt-5 flex gap-2">
          <button
            onClick={() => void save()}
            disabled={saving}
            className="rounded-lg bg-[#112f49] px-5 py-2.5 font-semibold text-white hover:bg-[#0c2237] disabled:opacity-60"
          >
            {saving ? "Saving…" : editing ? "Save changes" : "Create event"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#112f49]">Your events</h2>
        <button
          onClick={openCreate}
          className="rounded-lg bg-[#16c1f3] px-4 py-2 text-sm font-semibold text-[#112f49] hover:bg-[#0fb0e0]"
        >
          + New event
        </button>
      </div>

      {events.length === 0 && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
          No events yet. Create your first event to get started.
        </p>
      )}

      <div className="space-y-3">
        {events.map((ev) => (
          <div
            key={ev.id}
            className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    ev.status === "published"
                      ? "bg-emerald-100 text-emerald-800"
                      : ev.status === "cancelled"
                        ? "bg-rose-100 text-rose-700"
                        : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {ev.status}
                </span>
                {ev.is_paid ? (
                  <span className="rounded-full bg-[#e1f8ff] px-2 py-0.5 text-xs font-semibold text-[#112f49]">
                    {formatMoney(ev.price_cents, ev.currency)}
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                    Free
                  </span>
                )}
              </div>
              <p className="font-bold text-[#112f49]">{ev.title}</p>
              <p className="text-sm text-slate-500">
                {formatEventDateTime(ev.starts_at, ev.timezone)}
              </p>
              <p className="text-xs text-slate-400">/events/{ev.slug}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/admin/events/${ev.id}`}
                className="rounded-lg bg-[#112f49] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c2237]"
              >
                Registrants
              </Link>
              <Link
                href={`/checkin/${ev.slug}`}
                className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Check-in
              </Link>
              <button
                onClick={() => openEdit(ev)}
                className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Edit
              </button>
              <button
                onClick={() => void remove(ev)}
                className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  wide,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <label className="mb-1 block text-xs font-semibold text-slate-700">{label}</label>
      {children}
    </div>
  );
}
