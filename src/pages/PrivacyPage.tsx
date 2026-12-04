import { Link } from "react-router-dom";
import { ArrowLeftIcon } from "../components/Icons";
import { ThemePicker } from "../components/ThemePicker";

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--page-bg-soft)] text-[var(--text-primary)] px-6 py-12">
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            Back
          </Link>
          <ThemePicker />
        </div>

        <header className="border-b border-[var(--border)] pb-6">
          <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
          <p className="mt-2 text-xs font-sans text-[var(--text-secondary)]">
            Effective Date: December 2026
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">1. Data Collected</h2>
          <p>
            CourseTube stores only the information required to operate your study workspace: your authentication email, enrolled playlist IDs, per-lesson watch timestamps, completion states, target completion dates, and personal study notes.
          </p>

          <h2 className="text-lg font-semibold text-[var(--text-primary)]">2. Storage and Access Control</h2>
          <p>
            Account data is stored in PostgreSQL via Supabase with Row Level Security enabled. Your enrollments, progress records, and study notes are strictly scoped to your authenticated user ID and are not visible to other users.
          </p>

          <h2 className="text-lg font-semibold text-[var(--text-primary)]">3. Third-Party Services</h2>
          <p>
            CourseTube uses YouTube Data API v3 to fetch public playlist metadata and embeds videos via youtube-nocookie.com. Usage of embedded YouTube players is governed by the Google Privacy Policy.
          </p>

          <h2 className="text-lg font-semibold text-[var(--text-primary)]">4. Data Deletion</h2>
          <p>
            You can delete individual notes or remove course enrollments directly from the application at any time.
          </p>
        </section>
      </div>
    </div>
  );
}
