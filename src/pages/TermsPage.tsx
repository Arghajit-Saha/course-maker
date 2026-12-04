import { Link } from "react-router-dom";
import { ArrowLeftIcon } from "../components/Icons";
import { ThemePicker } from "../components/ThemePicker";

export function TermsPage() {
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
          <h1 className="text-3xl font-semibold tracking-tight">Terms of Service</h1>
          <p className="mt-2 text-xs font-sans text-[var(--text-secondary)]">
            Effective Date: December 2026
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">1. Service Scope</h2>
          <p>
            CourseTube indexes public and unlisted YouTube playlists into a structured study workspace with playback progress tracking and personal Markdown notes. All video streams remain hosted on YouTube and are displayed through the official YouTube IFrame Player API.
          </p>

          <h2 className="text-lg font-semibold text-[var(--text-primary)]">2. YouTube API Services</h2>
          <p>
            By using CourseTube, you agree to be bound by the YouTube Terms of Service. CourseTube does not download, re-host, or redistribute video files, and respects creator embedding restrictions.
          </p>

          <h2 className="text-lg font-semibold text-[var(--text-primary)]">3. User Accounts and Content</h2>
          <p>
            You are responsible for maintaining the security of your account credentials and for the study notes you create. You may remove your enrollments or delete your notes at any time.
          </p>

          <h2 className="text-lg font-semibold text-[var(--text-primary)]">4. Availability</h2>
          <p>
            Playlist availability depends on YouTube and the respective video creators. If a creator removes or makes a video private, CourseTube marks that lesson unavailable while preserving your existing notes.
          </p>
        </section>
      </div>
    </div>
  );
}
