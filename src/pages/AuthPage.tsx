import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { BookMarkIcon, GoogleLogo } from "../components/Icons";
import { ThemePicker } from "../components/ThemePicker";

export function AuthPage() {
  const { user } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (user) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);

    try {
      if (mode === "signin") {
        const { error: err } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (err) throw err;
      } else {
        const { error: err } = await supabase.auth.signUp({
          email,
          password,
        });
        if (err) throw err;
        setMessage(
          "Account created. If email confirmation is enabled, check your inbox."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/dashboard" },
    });
    if (err) setError(err.message);
  };

  return (
    <div className="min-h-screen bg-[var(--page-bg)] text-[var(--text-primary)] grid grid-cols-1 lg:grid-cols-12">
      <div className="order-2 lg:order-1 lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[var(--border)] p-6 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--strong-bg)] text-[var(--strong-fg)]">
            <BookMarkIcon className="h-4 w-4" />
          </div>
          <span className="font-serif-display text-lg font-semibold tracking-tight">
            CourseTube
          </span>
        </div>

        <div className="my-12 lg:my-0 max-w-2xl space-y-6">
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Focused Study Environment
          </p>
          <h1 className="text-4xl sm:text-5xl font-medium tracking-tight leading-[1.08] text-[var(--text-primary)]">
            Turn any YouTube playlist into a{" "}
            <span className="italic font-normal">structured</span> course.
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Paste a playlist link to index every lecture, track exact playback progress across sessions, and write timestamped Markdown notes without algorithmic feeds competing for your attention.
          </p>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-[var(--border)]">
            <div>
              <dt className="font-sans text-xs uppercase tracking-wider text-[var(--text-muted)]">
                01 / Indexing
              </dt>
              <dd className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                Automatic duration calculation, module grouping, and on-demand playlist sync.
              </dd>
            </div>
            <div>
              <dt className="font-sans text-xs uppercase tracking-wider text-[var(--text-muted)]">
                02 / Recall
              </dt>
              <dd className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                Exact-second resume, 90% auto-completion, and exportable timestamped Markdown notes.
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex items-center gap-5 text-xs text-[var(--text-muted)]">
          <Link to="/terms" className="hover:text-[var(--text-primary)] underline underline-offset-4">
            Terms of Service
          </Link>
          <Link to="/privacy" className="hover:text-[var(--text-primary)] underline underline-offset-4">
            Privacy Policy
          </Link>
        </div>
      </div>

      <div className="order-1 lg:order-2 lg:col-span-5 bg-[var(--surface)] p-6 sm:p-12 lg:p-16 flex items-center justify-center">
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-end">
            <ThemePicker />
          </div>
          <div>
            <h2 className="text-2xl font-medium text-[var(--text-primary)]">
              {mode === "signin" ? "Sign in to your library" : "Create your account"}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {mode === "signin"
                ? "Continue where you left off."
                : "Sync courses, progress, and notes across devices."}
            </p>
          </div>

          <div className="grid grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--page-bg)] p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={
                "rounded py-1.5 text-xs font-medium cursor-pointer " +
                (mode === "signin"
                  ? "bg-[var(--strong-bg)] text-[var(--strong-fg)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")
              }
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={
                "rounded py-1.5 text-xs font-medium cursor-pointer " +
                (mode === "signup"
                  ? "bg-[var(--strong-bg)] text-[var(--strong-fg)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")
              }
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block font-sans text-xs uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-focus)] focus:bg-[var(--surface)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-sans text-xs uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-focus)] focus:bg-[var(--surface)] focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-md border border-[var(--accent)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger-text)]">
                {error}
              </div>
            )}

            {message && (
              <div className="rounded-md border border-[var(--success)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--success-text)]">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--strong-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? "Please wait..."
                : mode === "signin"
                ? "Sign In"
                : "Create Account"}
            </button>
          </form>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <span className="font-sans text-xs uppercase tracking-widest text-[var(--text-faint)]">
              or
            </span>
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="flex w-full items-center justify-center gap-3 rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] py-3 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-focus)] hover:bg-[var(--surface-input)] cursor-pointer"
          >
            <GoogleLogo className="h-5 w-5 shrink-0" />
            Continue with Google
          </button>
        </div>
      </div>
    </div>
  );
}
