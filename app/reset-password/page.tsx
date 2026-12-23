"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

type Status = "checking" | "ready" | "invalid" | "saving";

const inputClass =
  "block w-full pl-10 pr-2 py-[10px] h-[40px] border border-[#c6c6cd] rounded-lg text-base bg-white text-[#0b1c30] placeholder-[#76777d] focus:outline-none focus:ring-2 focus:ring-[#005596] focus:border-transparent transition-shadow";

/**
 * Landing page for the link in the "reset password" email.
 *
 * The link arrives as /reset-password?code=…; the Supabase browser client
 * exchanges that code for a session as it loads. That only works in the same
 * browser the reset was requested from, and before the link expires.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("checking");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // getSession waits for the client to finish exchanging the code.
    createClient()
      .auth.getSession()
      .then(({ data }) => setStatus(data.session ? "ready" : "invalid"));
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    // Sign-in trims passwords and collapses repeated spaces, so store the
    // new one the same way or it would never match at sign-in.
    const tidy = (v: FormDataEntryValue | null) => String(v ?? "").trim().replace(/\s+/g, " ");
    const password = tidy(fd.get("password"));

    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== tidy(fd.get("confirm"))) return setError("The passwords do not match.");

    setError(null);
    setStatus("saving");
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      setStatus("ready");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="bg-[#f8f9ff] min-h-screen flex flex-col justify-center items-center p-4 md:p-10 font-sans text-[#0b1c30]">
      <main className="w-full max-w-[440px] bg-white rounded-xl border border-[#c6c6cd] shadow-[0_4px_6px_-1px_rgba(0,0,0,0.04),0_2px_4px_-1px_rgba(0,0,0,0.04)] p-6 md:p-8 relative z-10">
        <div className="text-center mb-8">
          <img alt="Business Convention" className="mx-auto mb-4 max-h-[80px] object-contain" src="/logo.png" />
          <h1 className="text-2xl md:text-3xl font-semibold text-[#005596] tracking-tight mb-2">
            Choose a New Password
          </h1>
        </div>

        {status === "checking" && (
          <p className="text-center text-sm text-[#45464d]">Checking your reset link…</p>
        )}

        {status === "invalid" && (
          <div className="space-y-4 text-center">
            <p className="rounded-lg bg-[#ffdad6] border border-[#ba1a1a]/20 px-4 py-3 text-sm text-[#93000a]">
              This reset link is invalid or has expired. Links work once, for a limited time, and only
              in the browser where you asked for them.
            </p>
            <a href="/forgot-password" className="text-[#005596] hover:underline font-medium text-sm">
              Send a new reset link
            </a>
          </div>
        )}

        {(status === "ready" || status === "saving") && (
          <form onSubmit={onSubmit} className="space-y-6">
            {[
              { id: "password", label: "New Password", icon: "lock", autoFocus: true },
              { id: "confirm", label: "Confirm New Password", icon: "lock_reset", autoFocus: false },
            ].map((f) => (
              <div key={f.id} className="space-y-2">
                <label className="block text-sm text-[#0b1c30] font-medium" htmlFor={f.id}>
                  {f.label}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                    <span className="material-symbols-outlined text-[#005596] text-[20px]">{f.icon}</span>
                  </div>
                  <input
                    className={inputClass}
                    id={f.id}
                    name={f.id}
                    type="password"
                    minLength={6}
                    required
                    autoComplete="new-password"
                    autoFocus={f.autoFocus}
                  />
                </div>
              </div>
            ))}

            {error && (
              <p className="rounded-lg bg-[#ffdad6] border border-[#ba1a1a]/20 px-4 py-2.5 text-sm text-[#93000a]">
                {error}
              </p>
            )}

            <button
              className="w-full h-[40px] bg-[#F15A24] hover:opacity-90 transition-all text-white text-base font-medium rounded-lg shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              type="submit"
              disabled={status === "saving"}
            >
              <span className="material-symbols-outlined text-[20px]">
                {status === "saving" ? "hourglass_empty" : "check"}
              </span>
              {status === "saving" ? "Saving..." : "Save Password"}
            </button>
          </form>
        )}

        <p className="text-center mt-6 text-sm text-[#45464d]">
          <a href="/login" className="text-[#005596] hover:underline font-medium">
            Back to sign in
          </a>
        </p>
      </main>
    </div>
  );
}
