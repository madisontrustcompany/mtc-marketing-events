"use client";

import { useState } from "react";

export function RegistrationForm({ eventSlug }: { eventSlug: string }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const form = e.currentTarget;
    const data = new FormData(form);
    const payload = {
      event_slug: eventSlug,
      first_name: String(data.get("first_name") ?? "").trim(),
      last_name: String(data.get("last_name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
    };

    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok || !json.ok) {
        setError(json.error || "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }

      // Paid -> go to Stripe Checkout. Free -> go to the ticket page.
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
      setError("Unexpected response. Please try again.");
      setSubmitting(false);
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none transition focus:border-[#16c1f3] focus:ring-2 focus:ring-[#16c1f3]/30";

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="first_name" className="mb-1 block text-sm font-semibold text-slate-700">
            First name *
          </label>
          <input id="first_name" name="first_name" required autoComplete="given-name" className={inputClass} />
        </div>
        <div>
          <label htmlFor="last_name" className="mb-1 block text-sm font-semibold text-slate-700">
            Last name *
          </label>
          <input id="last_name" name="last_name" required autoComplete="family-name" className={inputClass} />
        </div>
      </div>
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-semibold text-slate-700">
          Email address *
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" className={inputClass} />
      </div>
      <div>
        <label htmlFor="phone" className="mb-1 block text-sm font-semibold text-slate-700">
          Phone number *
        </label>
        <input id="phone" name="phone" type="tel" required autoComplete="tel" className={inputClass} />
      </div>

      {error && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-[#112f49] px-5 py-3 font-semibold text-white transition hover:bg-[#0c2237] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Submitting…" : "Register"}
      </button>
      <p className="text-center text-xs text-slate-500">
        By registering you agree to receive event-related communications from Madison Trust.
      </p>
    </form>
  );
}
