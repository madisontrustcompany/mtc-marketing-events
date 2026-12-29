"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

/**
 * Registration handoff page.
 *
 * Lets a WordPress Fluent Form redirect a successful submission here with the
 * registrant's details in the query string, e.g.:
 *
 *   /events-handoff?event_slug=test-event&first_name=Jane&last_name=Doe&email=jane@x.com&phone=5551234567
 *
 * This page POSTs them to /api/register (same-origin, so no CORS needed here)
 * and forwards to Stripe Checkout (paid) or the ticket page (free).
 */
export default function EventsHandoffPage() {
  const [message, setMessage] = useState("Completing your registration…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const params = new URLSearchParams(window.location.search);
      const payload = {
        event_slug: (params.get("event_slug") ?? "").trim(),
        first_name: (params.get("first_name") ?? "").trim(),
        last_name: (params.get("last_name") ?? "").trim(),
        email: (params.get("email") ?? "").trim(),
        phone: (params.get("phone") ?? "").trim(),
      };

      if (!payload.event_slug) {
        if (!cancelled) {
          setFailed(true);
          setMessage("This registration link is missing its event reference.");
        }
        return;
      }

      try {
        const res = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();

        if (cancelled) return;

        if (!res.ok || !json.ok) {
          setFailed(true);
          setMessage(json.error || "We couldn't complete your registration.");
          return;
        }

        // Paid -> Stripe Checkout. Free -> ticket page.
        if (json.checkout_url) {
          window.location.href = json.checkout_url;
          return;
        }
        if (json.redirect) {
          window.location.href = json.redirect;
          return;
        }
        if (json.already_registered && json.ticket_token) {
          window.location.href = `/t/${json.ticket_token}`;
          return;
        }
        setFailed(true);
        setMessage("Unexpected response. Please try again or contact us.");
      } catch {
        if (!cancelled) {
          setFailed(true);
          setMessage("Network error. Please try again.");
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-lg font-bold text-[#112f49]">Madison Trust Events</h1>
        <p className={`mt-3 text-sm ${failed ? "text-rose-600" : "text-slate-600"}`}>
          {message}
        </p>
        {failed && (
          <Link
            href="https://www.madisontrust.com/events/"
            className="mt-5 inline-block rounded-lg bg-[#112f49] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c2237]"
          >
            Back to events
          </Link>
        )}
      </div>
    </main>
  );
}
