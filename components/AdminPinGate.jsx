"use client";

import { useEffect, useState } from "react";
import StockCatalog from "@/components/StockCatalog";

export default function AdminPinGate() {
  const [status, setStatus] = useState("checking"); // "checking" | "locked" | "unlocked"
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/admin/auth", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Unable to verify session. Please try again.");
          setStatus("locked");
          return;
        }
        setStatus(data.authenticated ? "unlocked" : "locked");
      })
      .catch(() => {
        if (!active) return;
        setStatus("locked");
      });

    return () => {
      active = false;
    };
  }, []);

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Incorrect PIN");
        setPin("");
        return;
      }
      setPin("");
      setStatus("unlocked");
    } catch {
      setError("Failed to verify PIN. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLock = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setPin("");
    setError("");
    setStatus("locked");
  };

  if (status === "checking") {
    return <div className="py-14 text-center text-sm text-[#666]">Loading...</div>;
  }

  if (status === "unlocked") {
    return <StockCatalog isAdmin onLock={handleLock} />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f6f6] p-5">
      <form
        onSubmit={handleUnlock}
        className="w-full max-w-[340px] space-y-4 rounded-[14px] border border-[#e8e8e8] bg-white p-6 shadow-[0_8px_24px_rgba(0,0,0,0.05)]"
      >
        <div className="flex flex-col items-center gap-2 text-center">
       
          <p className="text-xs text-[#666]">Enter your PIN to manage stock</p>
        </div>

        {error && (
          <div className="rounded-lgtext-center text-xs text-red-700">
            {error}
          </div>
        )}

        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          autoComplete="current-password"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Enter PIN"
          className="w-full rounded-xl border border-[#ddd] bg-[#fafafa] px-4 py-2.5 text-center  outline-none focus:border-[#111] focus:bg-white"
        />

        <button
          type="submit"
          disabled={submitting || !pin.trim()}
          className="w-full cursor-pointer rounded-xl bg-[#111] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#222] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submitting ? "Checking..." : "Unlock"}
        </button>
      </form>
    </div>
  );
}
