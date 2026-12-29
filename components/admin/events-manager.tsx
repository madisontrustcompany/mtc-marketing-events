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
  event_type: "hosted" as EventRecord["event_type"],
  title: "",
  subtitle: "",
  description: "",
  event_website: "",
  city: "",
  state: "",
  tags: "",
  is_featured: false,
  event_confirmed: true,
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
  networking_event_enabled: false,
  networking_event_name: "",
  networking_event_description: "",
  networking_event_date: "",
  networking_event_start_time: "",
  networking_event_end_time: "",
  networking_event_timezone: "",
  networking_event_venue_address: "",
  registration_enabled: true,
  registration_deadline: "",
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

function toIsoUtc(local: string): string | null {
  if (!local) return null;
  // datetime-local -> "YYYY-MM-DDTHH:MM"; we treat it as UTC.
  const [d, t] = local.split("T");
  if (!d || !t) return null;
  return `${d}T${t.length === 5 ? `${t}:00` : t}Z`;
}

function fromEvent(ev: EventRecord): FormState {
  return {
    slug: ev.slug,
    event_type: ev.event_type,
    title: ev.title,
    subtitle: ev.subtitle ?? "",
    description: ev.description ?? "",
    event_website: ev.event_website ?? "",
    city: ev.city ?? "",
    state: ev.state ?? "",
    tags: (ev.tags ?? []).join(", "),
    is_featured: ev.is_featured === 1,
    event_confirmed: ev.event_confirmed === 1,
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
    networking_event_enabled: ev.networking_event_enabled === 1,
    networking_event_name: ev.networking_event_name ?? "",
    networking_event_description: ev.networking_event_description ?? "",
    networking_event_date: ev.networking_event_date ?? "",
    networking_event_start_time: ev.networking_event_start_time ?? "",
    networking_event_end_time: ev.networking_event_end_time ?? "",
    networking_event_timezone: ev.networking_event_timezone ?? "",
    networking_event_venue_address: ev.networking_event_venue_address ?? "",
    registration_enabled: ev.registration_enabled === 1,
    registration_deadline: toDatetimeLocal(ev.registration_deadline),
  };
}

function toPayload(form: FormState) {
  const [datePart, timePart] = form.starts_at.split("T");
  const tags = form.tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return {
    slug: form.slug.trim(),
    event_type: form.event_type,
    title: form.title.trim(),
    subtitle: form.subtitle.trim() || null,
    description: form.description.trim() || null,
    event_website: form.event_website.trim() || null,
    city: form.city.trim() || null,
    state: form.state.trim() || null,
    tags: tags.length ? tags : null,
    is_featured: form.is_featured ? 1 : 0,
    event_confirmed: form.event_confirmed ? 1 : 0,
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
    networking_event_enabled: form.networking_event_enabled ? 1 : 0,
    networking_event_name: form.networking_event_name.trim() || null,
    networking_event_description: form.networking_event_description.trim() || null,
    networking_event_date: form.networking_event_date.trim() || null,
    networking_event_start_time: form.networking_event_start_time.trim() || null,
    networking_event_end_time: form.networking_event_end_time.trim() || null,
    networking_event_timezone: form.networking_event_timezone.trim() || null,
    networking_event_venue_address: form.networking_event_venue_address.trim() || null,
    registration_enabled: form.registration_enabled ? 1 : 0,
    registration_deadline: toIsoUtc(form.registration_deadline),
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
          <Field label="Event type *">
            <select
              className={input}
              value={form.event_type}
              onChange={(e) => setForm({ ...form, event_type: e.target.value as FormState["event_type"] })}
            >
              <option value="hosted">Hosted — MTC networking event (registrable)</option>
              <option value="attending">Attending — conference we&apos;ll be at (informational)</option>
            </select>
          </Field>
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

          {/* Conference / attending details */}
          <Field label="Event website (conference)">
            <input className={input} value={form.event_website} onChange={(e) => setForm({ ...form, event_website: e.target.value })} />
          </Field>
          <Field label="City">
            <input className={input} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
          <Field label="State">
            <input className={input} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          </Field>
          <Field label="Tags (comma-separated)">
            <input className={input} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="Real Estate, Networking" />
          </Field>
          <Field label="Flags">
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} />
                Featured
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.event_confirmed} onChange={(e) => setForm({ ...form, event_confirmed: e.target.checked })} />
                Confirmed
              </label>
            </div>
          </Field>
          <Field label="Check-in PIN (shared team PIN)">
            <input className={input} value={form.checkin_pin} onChange={(e) => setForm({ ...form, checkin_pin: e.target.value })} />
          </Field>
        </div>

        {form.event_type === "hosted" && (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Field label="Capacity (blank = unlimited)">
                <input type="number" min={0} className={input} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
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
              <Field label="Registration">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.registration_enabled} onChange={(e) => setForm({ ...form, registration_enabled: e.target.checked })} />
                  Registration enabled
                </label>
              </Field>
              <Field label="Registration deadline (UTC)">
                <input type="datetime-local" className={input} value={form.registration_deadline} onChange={(e) => setForm({ ...form, registration_deadline: e.target.value })} />
              </Field>
              <Field label="Networking event details">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.networking_event_enabled} onChange={(e) => setForm({ ...form, networking_event_enabled: e.target.checked })} />
                  Show networking-event details
                </label>
              </Field>
            </div>

            {form.networking_event_enabled && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Networking event name">
                  <input className={input} value={form.networking_event_name} onChange={(e) => setForm({ ...form, networking_event_name: e.target.value })} />
                </Field>
                <Field label="Networking event description" wide>
                  <textarea className={input} rows={2} value={form.networking_event_description} onChange={(e) => setForm({ ...form, networking_event_description: e.target.value })} />
                </Field>
                <Field label="Networking event date">
                  <input type="date" className={input} value={form.networking_event_date} onChange={(e) => setForm({ ...form, networking_event_date: e.target.value })} />
                </Field>
                <Field label="Networking event start time">
                  <input type="time" className={input} value={form.networking_event_start_time} onChange={(e) => setForm({ ...form, networking_event_start_time: e.target.value })} />
                </Field>
                <Field label="Networking event end time">
                  <input type="time" className={input} value={form.networking_event_end_time} onChange={(e) => setForm({ ...form, networking_event_end_time: e.target.value })} />
                </Field>
                <Field label="Networking event timezone">
                  <input className={input} value={form.networking_event_timezone} onChange={(e) => setForm({ ...form, networking_event_timezone: e.target.value })} />
                </Field>
                <Field label="Networking event venue address" wide>
                  <input className={input} value={form.networking_event_venue_address} onChange={(e) => setForm({ ...form, networking_event_venue_address: e.target.value })} />
                </Field>
              </div>
            )}
          </>
        )}

        {form.event_type === "attending" && (
          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Attending events are informational only — no registration, tickets, or check-in. They appear on the public events list.
          </p>
        )}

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
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    ev.event_type === "attending"
                      ? "bg-indigo-100 text-indigo-800"
                      : "bg-[#e1f8ff] text-[#112f49]"
                  }`}
                >
                  {ev.event_type === "attending" ? "Attending" : "Hosted"}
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
