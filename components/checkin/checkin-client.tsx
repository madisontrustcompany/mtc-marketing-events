"use client";

/*
 * The check-in scanner is deliberately imperative: it drives a camera via
 * html5-qrcode, manages a localStorage-backed offline queue, and fires network
 * calls from event handlers. The React Compiler's purity/memoization lint rules
 * are too strict for this pattern, so they're disabled for this file only.
 */
/* eslint-disable react-hooks/purity, react-hooks/immutability, react-hooks/set-state-in-effect */

import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

interface EventLite {
  id: number;
  slug: string;
  title: string;
  starts_at: string;
  timezone: string;
  location_name: string | null;
}

interface CheckinResult {
  ok: boolean;
  name?: string;
  message?: string;
  already?: boolean;
  offline?: boolean;
}

interface SearchResult {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  attended: 0 | 1;
  payment_status: string;
}

type QueueItem = {
  id: string;
  type: "token" | "registration";
  value: string;
  ts: number;
};

const QUEUE_KEY = "mtc_checkin_queue_v1";
const DEVICE_KEY = "mtc_checkin_device_v1";

// -------------------------- Offline queue helpers --------------------------

function readQueue(): QueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

function writeQueue(items: QueueItem[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    /* ignore quota errors */
  }
}

function getDeviceLabel(): string {
  if (typeof window === "undefined") return "device";
  let label = localStorage.getItem(DEVICE_KEY);
  if (!label) {
    label = `device-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(DEVICE_KEY, label);
  }
  return label;
}

export function CheckinClient({
  event,
  initialPinOk,
}: {
  event: EventLite;
  initialPinOk: boolean;
}) {
  const [pinOk, setPinOk] = useState(initialPinOk);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSubmitting, setPinSubmitting] = useState(false);

  if (!pinOk) {
    return (
      <PinGate
        eventSlug={event.slug}
        title={event.title}
        pin={pin}
        setPin={setPin}
        error={pinError}
        submitting={pinSubmitting}
        onSubmit={async (e) => {
          e.preventDefault();
          setPinError(null);
          setPinSubmitting(true);
          try {
            const res = await fetch("/api/checkin/auth", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ event_slug: event.slug, pin }),
            });
            const json = await res.json();
            if (!res.ok || !json.ok) {
              setPinError(json.error || "Incorrect PIN");
              return;
            }
            setPinOk(true);
          } catch {
            setPinError("Network error. Please try again.");
          } finally {
            setPinSubmitting(false);
          }
        }}
      />
    );
  }

  return <Scanner event={event} />;
}

function PinGate(props: {
  eventSlug: string;
  title: string;
  pin: string;
  setPin: (v: string) => void;
  error: string | null;
  submitting: boolean;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#112f49]">Check-in</h2>
      <p className="mb-4 text-sm text-slate-600">{props.title}</p>
      <form onSubmit={props.onSubmit} className="space-y-3">
        <label htmlFor="pin" className="block text-sm font-semibold text-slate-700">
          Enter the team PIN
        </label>
        <input
          id="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={props.pin}
          onChange={(e) => props.setPin(e.target.value)}
          required
          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-[#16c1f3] focus:ring-2 focus:ring-[#16c1f3]/30"
        />
        {props.error && <p className="text-sm text-rose-600">{props.error}</p>}
        <button
          type="submit"
          disabled={props.submitting}
          className="w-full rounded-lg bg-[#112f49] px-4 py-2.5 font-semibold text-white hover:bg-[#0c2237] disabled:opacity-60"
        >
          {props.submitting ? "Checking…" : "Unlock check-in"}
        </button>
      </form>
    </div>
  );
}

// ------------------------------ Scanner ------------------------------------

function Scanner({ event }: { event: EventLite }) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [results, setResults] = useState<CheckinResult[]>([]);
  const [queueCount, setQueueCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const lastScanRef = useRef<{ value: string; ts: number } | null>(null);
  const [online, setOnline] = useState(true);

  const device = useRef<string>("device");

  useEffect(() => {
    device.current = getDeviceLabel();
    setQueueCount(readQueue().length);
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);

    const onOnline = () => {
      setOnline(true);
      void flushQueue();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
    // flushQueue reads fresh localStorage and is intentionally excluded — run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pushResult(r: CheckinResult) {
    setResults((prev) => [r, ...prev].slice(0, 25));
  }

  async function sendToken(token: string): Promise<CheckinResult> {
    const res = await fetch("/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event_slug: event.slug,
        ticket_token: token,
        checked_in_by: device.current,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, message: json.error || "Check-in failed" };
    }
    const reg = json.registration;
    return {
      ok: true,
      name: `${reg.first_name} ${reg.last_name}`,
      already: !!reg.already_checked_in,
    };
  }

  async function sendRegistrationId(id: number): Promise<CheckinResult> {
    const res = await fetch("/api/checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event_slug: event.slug,
        registration_id: id,
        checked_in_by: device.current,
        manual: true,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, message: json.error || "Check-in failed" };
    }
    const reg = json.registration;
    return {
      ok: true,
      name: `${reg.first_name} ${reg.last_name}`,
      already: !!reg.already_checked_in,
    };
  }

  function enqueue(type: QueueItem["type"], value: string) {
    const items = readQueue();
    const item: QueueItem = { id: `${Date.now()}-${Math.random()}`, type, value, ts: Date.now() };
    items.push(item);
    writeQueue(items);
    setQueueCount(items.length);
  }

  async function flushQueue() {
    const items = readQueue();
    if (items.length === 0) return;
    const remaining: QueueItem[] = [];
    for (const item of items) {
      try {
        const r =
          item.type === "token"
            ? await sendToken(item.value)
            : await sendRegistrationId(Number(item.value));
        if (r.ok) {
          pushResult({
            ok: true,
            name: r.name,
            already: r.already,
            offline: true,
            message: "Synced from offline",
          });
        } else if (r.message?.includes("already")) {
          // treat as done
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }
    writeQueue(remaining);
    setQueueCount(remaining.length);
  }

  async function handleToken(token: string) {
    // debounce duplicate scans within 3 seconds
    const now = Date.now();
    if (
      lastScanRef.current &&
      lastScanRef.current.value === token &&
      now - lastScanRef.current.ts < 3000
    ) {
      return;
    }
    lastScanRef.current = { value: token, ts: now };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueue("token", token);
      pushResult({ ok: true, message: "Offline — queued for sync", offline: true });
      return;
    }

    try {
      const r = await sendToken(token);
      if (!r.ok && !r.message?.includes("network")) {
        // simple network failure detection: fall back to queue on fetch error
        pushResult(r);
        return;
      }
      pushResult(r);
    } catch {
      enqueue("token", token);
      pushResult({ ok: true, message: "Offline — queued for sync", offline: true });
    }
  }

  async function startScanner() {
    setCameraError(null);
    try {
      const scanner = new Html5Qrcode("mtc-qr-reader");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: (w, h) => {
            const min = Math.min(w, h);
            return { width: Math.round(min * 0.7), height: Math.round(min * 0.7) };
          },
        },
        (decodedText) => {
          // Extract the ticket token from the URL if a full URL was encoded.
          const token = extractToken(decodedText);
          if (token) void handleToken(token);
        },
        () => {
          /* per-frame decode errors are noisy — ignore */
        },
      );
      setScanning(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not access camera";
      setCameraError(msg);
    }
  }

  async function stopScanner() {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    setScanning(false);
    if (scanner) {
      try {
        await scanner.stop();
        scanner.clear();
      } catch {
        /* already stopped */
      }
    }
  }

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  async function onSearch() {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `/api/checkin/search?event=${encodeURIComponent(event.slug)}&q=${encodeURIComponent(q)}`,
      );
      const json = await res.json();
      if (res.ok && json.ok) setSearchResults(json.results);
      else setSearchResults([]);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function manualCheckin(id: number) {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        enqueue("registration", String(id));
        pushResult({ ok: true, message: "Offline — queued for sync", offline: true });
        return;
      }
      const r = await sendRegistrationId(id);
      pushResult(r);
    } catch {
      enqueue("registration", String(id));
      pushResult({ ok: true, message: "Offline — queued for sync", offline: true });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-[#112f49]">{event.title}</span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
          {online ? "Online" : "Offline"}
        </span>
        {queueCount > 0 && (
          <button
            onClick={() => void flushQueue()}
            className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 hover:bg-amber-200"
          >
            {queueCount} queued — tap to sync
          </button>
        )}
      </div>

      {/* Scanner controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#112f49]">Scan tickets</h2>
          {!scanning ? (
            <button
              onClick={() => void startScanner()}
              className="rounded-lg bg-[#16c1f3] px-4 py-2 text-sm font-semibold text-[#112f49] hover:bg-[#0fb0e0]"
            >
              Start camera
            </button>
          ) : (
            <button
              onClick={() => void stopScanner()}
              className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-300"
            >
              Stop camera
            </button>
          )}
        </div>
        <div id="mtc-qr-reader" className="mt-4 overflow-hidden rounded-lg" />
        {cameraError && (
          <p className="mt-2 text-sm text-rose-600">
            {cameraError}. Check camera permissions, or use manual check-in below.
          </p>
        )}
      </div>

      {/* Manual check-in */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-base font-bold text-[#112f49]">Manual check-in</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSearch();
          }}
          className="flex gap-2"
        >
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name or email"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-[#16c1f3] focus:ring-2 focus:ring-[#16c1f3]/30"
          />
          <button
            type="submit"
            disabled={searching}
            className="rounded-lg bg-[#112f49] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c2237] disabled:opacity-60"
          >
            {searching ? "…" : "Search"}
          </button>
        </form>

        {searchResults.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100">
            {searchResults.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <p className="font-semibold text-slate-800">
                    {r.first_name} {r.last_name}
                  </p>
                  <p className="text-slate-500">{r.email}</p>
                </div>
                {r.attended ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    Checked in
                  </span>
                ) : (
                  <button
                    onClick={() => void manualCheckin(r.id)}
                    className="rounded-lg bg-[#16c1f3] px-3 py-1.5 text-xs font-semibold text-[#112f49] hover:bg-[#0fb0e0]"
                  >
                    Check in
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Recent results */}
      {results.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-base font-bold text-[#112f49]">Recent scans</h2>
          <ul className="space-y-2">
            {results.map((r, i) => (
              <li
                key={i}
                className={`rounded-lg px-3 py-2 text-sm ${
                  r.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
                }`}
              >
                {r.ok ? (
                  <span>
                    ✓ {r.name ? <strong>{r.name}</strong> : "Checked in"}
                    {r.already ? " (already checked in)" : ""}
                    {r.offline ? " — offline" : ""}
                    {r.message ? ` — ${r.message}` : ""}
                  </span>
                ) : (
                  <span>✗ {r.message}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Extract a ticket token from either a raw token or a full ticket URL. */
function extractToken(decoded: string): string | null {
  const trimmed = decoded.trim();
  const m = trimmed.match(/\/t\/(t_[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/);
  if (m) return m[1];
  if (/^t_[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trimmed)) return trimmed;
  return null;
}
