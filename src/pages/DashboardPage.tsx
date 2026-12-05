import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { importPlaylist } from "../lib/importPlaylist";
import { useAuth } from "../context/AuthContext";
import { formatDuration } from "../lib/format";
import {
  BookMarkIcon,
  CloseIcon,
  GridViewIcon,
  ListViewIcon,
  PlayIcon,
  SearchIcon,
  TrashIcon,
} from "../components/Icons";
import { DashboardSkeleton, SkeletonBlock } from "../components/Skeleton";
import type { DashboardCourse } from "../types";
import { usePageTitle } from "../hooks/usePageTitle";

function getPlaylistId(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(
      trimmed.startsWith("www.") ? `https://${trimmed}` : trimmed
    );
    const youtubeHosts = [
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "music.youtube.com",
    ];
    const playlistId = url.searchParams.get("list");
    return youtubeHosts.includes(url.hostname) && playlistId && /^[\w-]+$/.test(playlistId)
      ? playlistId
      : null;
  } catch {
    return /^[\w-]{10,}$/.test(trimmed) ? trimmed : null;
  }
}

export function DashboardPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  usePageTitle("Your Courses");

  const [courses, setCourses] = useState<DashboardCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importDialogRef = useRef<HTMLDialogElement>(null);
  const playlistInputRef = useRef<HTMLInputElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "progress" | "duration">("recent");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "index">("grid");

  const sortOptions = [
    { value: "recent", label: "Recently added", detail: "Newest courses first" },
    { value: "progress", label: "Most progress", detail: "Courses closest to completion" },
    { value: "duration", label: "Longest first", detail: "Highest total watch time" },
  ] as const;

  const loadCourses = async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase.rpc("get_dashboard_courses");
    if (err) {
      setError(err.message);
    } else {
      setCourses((data as DashboardCourse[]) ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadCourses();
  }, []);

  useEffect(() => {
    const dialog = importDialogRef.current;
    if (isImportOpen && dialog && !dialog.open) {
      dialog.showModal();
      playlistInputRef.current?.focus();
    } else if (!isImportOpen && dialog?.open) {
      dialog.close();
    }
  }, [isImportOpen]);

  useEffect(() => {
    if (!sortMenuOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !sortMenuRef.current?.contains(event.target)
      ) {
        setSortMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSortMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [sortMenuOpen]);

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!getPlaylistId(playlistUrl)) {
      setError("Enter a valid YouTube playlist URL or ID.");
      return;
    }
    setImporting(true);
    setError(null);

    try {
      const data = await importPlaylist(playlistUrl.trim(), false);
      if (!data.courseId) {
        throw new Error("The playlist function did not return a course ID.");
      }

      setPlaylistUrl("");
      setIsImportOpen(false);
      navigate("/course/" + data.courseId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to import playlist"
      );
    } finally {
      setImporting(false);
    }
  };

  const handleUnenroll = async (courseId: string) => {
    if (!user) return;
    const { error: err } = await supabase
      .from("enrollments")
      .delete()
      .eq("user_id", user.id)
      .eq("course_id", courseId);

    if (err) {
      setError(err.message);
      return;
    }
    setCourses((prev) => prev.filter((c) => c.course_id !== courseId));
  };

  const totalCompleted = courses.reduce(
    (sum, c) =>
      sum +
      Math.min(
        Math.max(0, Math.floor(Number(c.completed_lessons) || 0)),
        Math.max(0, Math.floor(Number(c.video_count) || 0))
      ),
    0
  );
  const totalWatchedSec = courses.reduce(
    (sum, c) => {
      const watchedSec = Math.max(0, Number(c.watched_duration_sec) || 0);
      const courseDuration = Math.max(0, Number(c.total_duration_sec) || 0);
      return sum + Math.min(watchedSec, courseDuration || watchedSec);
    },
    0
  );

  const featuredCourse = useMemo(() => {
    if (courses.length === 0) return null;
    const inProgress = courses.find((c) => {
      const done = Number(c.completed_lessons || 0);
      return done > 0 && done < c.video_count;
    });
    return inProgress ?? courses[0];
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = courses.filter((c) => {
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.channel_name.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "duration") {
        return b.total_duration_sec - a.total_duration_sec;
      }
      if (sortBy === "progress") {
        const pctA =
          a.video_count > 0 ? Number(a.completed_lessons) / a.video_count : 0;
        const pctB =
          b.video_count > 0 ? Number(b.completed_lessons) / b.video_count : 0;
        return pctB - pctA;
      }
      return (
        new Date(b.enrolled_at).getTime() - new Date(a.enrolled_at).getTime()
      );
    });
  }, [courses, searchQuery, sortBy]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--page-bg)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-20 h-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto w-full max-w-[1440px] flex h-full items-center justify-between px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--strong-bg)] text-[var(--strong-fg)]">
              <BookMarkIcon className="h-3.5 w-3.5" />
            </div>
            <span className="font-serif-display text-xl font-bold tracking-tight">
              CourseTube
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden sm:inline font-sans text-xs text-[var(--text-muted)]">
              {user?.email}
            </span>
            <button
              onClick={signOut}
              className="rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-focus)] cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 lg:px-8 py-10 space-y-12">
        {/* Top Row: Title + Ledger Stats */}
        <section
          aria-busy={loading}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[var(--border)] pb-6"
        >
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Your Courses
          </h1>
          <div className="flex flex-wrap items-center gap-8 text-sm">
            <div>
              <p className="font-sans text-sm font-medium text-[var(--text-muted)]">
                Courses
              </p>
              <div className="font-sans text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {loading ? (
                  <SkeletonBlock className="mt-1 h-7 w-10" />
                ) : error ? (
                  "—"
                ) : (
                  courses.length
                )}
              </div>
            </div>
            <div>
              <p className="font-sans text-sm font-medium text-[var(--text-muted)]">
                Lessons completed
              </p>
              <div className="font-sans text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {loading ? (
                  <SkeletonBlock className="mt-1 h-7 w-12" />
                ) : error ? (
                  "—"
                ) : (
                  totalCompleted
                )}
              </div>
            </div>
            <div>
              <p className="font-sans text-sm font-medium text-[var(--text-muted)]">
                Watch time
              </p>
              <div className="font-sans text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                {loading ? (
                  <SkeletonBlock className="mt-1 h-7 w-16" />
                ) : error ? (
                  "—"
                ) : (
                  formatDuration(totalWatchedSec)
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface-soft)] px-6 py-6">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">Start something new</h2>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              Import a YouTube playlist into your study library.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setIsImportOpen(true);
            }}
            className="rounded-md bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--strong-fg)] hover:bg-[var(--accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)] cursor-pointer"
          >
Add a playlist
          </button>
          {error && !isImportOpen && (
            <div role="alert" className="basis-full rounded-md border border-[var(--accent)] bg-[var(--danger-soft)] px-3.5 py-2 text-sm text-[var(--danger-text)]">
              {error}
            </div>
          )}
        </section>

        <dialog
          ref={importDialogRef}
          aria-labelledby="import-dialog-title"
          aria-describedby="import-dialog-description"
          onCancel={(event) => {
            event.preventDefault();
            setIsImportOpen(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsImportOpen(false);
          }}
          className="m-auto w-[min(94vw,620px)] max-h-[90vh] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-[var(--strong-bg)]/45"
        >
          <form onSubmit={handleImport} className="p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="import-dialog-title" className="text-xl font-medium">
                  Import a playlist
                </h2>
                <p id="import-dialog-description" className="mt-1 text-sm text-[var(--text-muted)]">
                  Add a public or unlisted YouTube playlist to your library.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                aria-label="Close import dialog"
                data-icon-button
                className="rounded-md p-2 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <label htmlFor="playlist-url" className="mt-6 block text-sm font-medium">
              YouTube playlist link or ID
            </label>
            <input
              ref={playlistInputRef}
              id="playlist-url"
              type="text"
              required
              value={playlistUrl}
              onChange={(event) => {
                setPlaylistUrl(event.target.value);
                setError(null);
              }}
              placeholder="https://www.youtube.com/playlist?list=..."
              className="mt-2 w-full min-w-0 rounded-md border border-[var(--border-control)] bg-[var(--surface-input)] px-3.5 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-focus)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]/10"
            />

            <div className="mt-4 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-hover)]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-3.5 py-2.5">
                <span className="text-sm font-medium">Playlist preview</span>
                <span className="text-xs text-[var(--text-muted)]">
                  {getPlaylistId(playlistUrl) ? "Ready to review" : "Paste a valid playlist link"}
                </span>
              </div>
              {getPlaylistId(playlistUrl) ? (
                <div className="aspect-video bg-[var(--strong-bg)]">
                  <iframe
                    title="YouTube playlist preview"
                    src={`https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(getPlaylistId(playlistUrl)!)}`}
                    className="h-full w-full border-0"
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="flex aspect-video items-center justify-center px-6 text-center text-sm text-[var(--text-muted)]">
                  A playlist preview will appear here once the link is valid.
                </div>
              )}
            </div>

            {error && (
              <div role="alert" className="mt-4 rounded-md border border-[var(--accent)] bg-[var(--danger-soft)] px-3.5 py-2 text-sm text-[var(--danger-text)]">
                {error}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="rounded-md border border-[var(--border-control)] px-4 py-2.5 text-sm font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={importing || !getPlaylistId(playlistUrl)}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[var(--strong-bg)] px-4 py-2.5 text-sm font-medium text-[var(--strong-fg)] hover:bg-[var(--strong-hover)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {importing && (
                  <span className="loading-spinner" aria-hidden="true" />
                )}
                {importing ? "Importing playlist..." : "Confirm import"}
              </button>
            </div>
          </form>
        </dialog>

        {loading ? (
          <DashboardSkeleton />
        ) : courses.length === 0 ? (
          <section className="rounded-lg border border-dashed border-[var(--border-control)] bg-[var(--surface)] px-6 py-16 text-center space-y-2">
            <h2 className="text-xl font-medium text-[var(--text-primary)]">
              Your study desk is empty
            </h2>
            <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
              Paste any public or unlisted YouTube playlist link above. CourseTube will index every video, calculate total watch time, and set up your study workspace.
            </p>
          </section>
        ) : (
          <>
            {/* Continue Learning Spotlight */}
            {featuredCourse && !searchQuery && (
              <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
                <div className="relative aspect-video md:aspect-auto md:min-h-[150px] bg-[var(--track)] border-b md:border-b-0 md:border-r border-[var(--border)] overflow-hidden">
                  {featuredCourse.thumbnail_url ? (
                    <img
                      src={featuredCourse.thumbnail_url}
                      alt={featuredCourse.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full min-h-[220px] items-center justify-center text-[var(--text-faint)]">
                      <BookMarkIcon className="h-8 w-8" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 p-5 sm:p-6 flex flex-col justify-between space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-end gap-2">
                      <span className="font-sans text-xs text-[var(--text-muted)]">
                        {featuredCourse.video_count} lessons
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-medium leading-tight text-[var(--text-primary)] line-clamp-2">
                      {featuredCourse.title}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      {featuredCourse.channel_name}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {(() => {
                      const done = Number(featuredCourse.completed_lessons || 0);
                      const pct =
                        featuredCourse.video_count > 0
                          ? Math.round((done / featuredCourse.video_count) * 100)
                          : 0;
                      const rem = Math.max(
                        0,
                        featuredCourse.total_duration_sec -
                          Number(featuredCourse.watched_duration_sec || 0)
                      );
                      return (
                        <div>
                          <div className="flex justify-between font-sans text-xs text-[var(--text-secondary)] mb-1.5">
                            <span>
                              {done} / {featuredCourse.video_count} completed ({pct}%)
                            </span>
                            <span>{formatDuration(rem)} remaining</span>
                          </div>
                          <div className="h-1.5 w-full rounded-sm bg-[var(--track)] overflow-hidden">
                            <div
                              className="h-full bg-[var(--success)]"
                              style={{ width: pct + "%" }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() =>
                          navigate("/course/" + featuredCourse.course_id)
                        }
                        className="inline-flex items-center gap-2 rounded-md bg-[var(--strong-bg)] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--strong-fg)] hover:bg-[var(--strong-hover)] cursor-pointer"
                      >
                        <PlayIcon className="h-3.5 w-3.5" />
                        Resume Workspace
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Library Toolbar */}
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-faint)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter enrolled courses..."
                    className="w-full rounded-full border border-[var(--border-control)] bg-[var(--surface)] pl-10 pr-4 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-focus)] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative" ref={sortMenuRef}>
                    <button
                      type="button"
                      onClick={() => setSortMenuOpen((open) => !open)}
                      aria-haspopup="true"
                      aria-expanded={sortMenuOpen}
                      aria-controls="course-sort-options"
                      className="dashboard-sort-trigger"
                    >
                      <span className="dashboard-sort-label">Sort by</span>
                      <span className="dashboard-sort-value">
                        {sortOptions.find((option) => option.value === sortBy)?.label}
                      </span>
                      <span
                        className={
                          "dashboard-sort-chevron " +
                          (sortMenuOpen ? "is-open" : "")
                        }
                        aria-hidden="true"
                      />
                    </button>

                    {sortMenuOpen && (
                      <div
                        id="course-sort-options"
                        className="dashboard-sort-menu"
                        role="group"
                        aria-label="Sort courses"
                      >
                        {sortOptions.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={sortBy === option.value}
                            onClick={() => {
                              setSortBy(option.value);
                              setSortMenuOpen(false);
                            }}
                            className={
                              "dashboard-sort-option " +
                              (sortBy === option.value ? "is-selected" : "")
                            }
                          >
                            <span className="dashboard-sort-option-copy">
                              <span className="dashboard-sort-option-title">
                                {option.label}
                              </span>
                              <span className="dashboard-sort-option-detail">
                                {option.detail}
                              </span>
                            </span>
                            <span className="dashboard-sort-option-mark" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex rounded-md border border-[var(--border-control)] bg-[var(--surface)] p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("grid")}
                      title="Grid view"
                      data-icon-button
                      className={
                        "rounded p-1.5 cursor-pointer " +
                        (viewMode === "grid"
                          ? "bg-[var(--strong-bg)] text-[var(--strong-fg)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")
                      }
                    >
                      <GridViewIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("index")}
                      title="Index list view"
                      data-icon-button
                      className={
                        "rounded p-1.5 cursor-pointer " +
                        (viewMode === "index"
                          ? "bg-[var(--strong-bg)] text-[var(--strong-fg)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")
                      }
                    >
                      <ListViewIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {filteredCourses.length === 0 ? (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-muted)]">
                  No courses match your search.
                </div>
              ) : viewMode === "grid" ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 lg:grid-cols-[repeat(auto-fill,minmax(360px,1fr))] lg:gap-5">
                  {filteredCourses.map((course) => {
                    const completed = Number(course.completed_lessons || 0);
                    const pct =
                      course.video_count > 0
                        ? Math.round((completed / course.video_count) * 100)
                        : 0;
                    const remainingSec = Math.max(
                      0,
                      course.total_duration_sec -
                        Number(course.watched_duration_sec || 0)
                    );

                    return (
                      <article
                        key={course.course_id}
                        className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
                      >
                        <div className="relative aspect-video bg-[var(--track)] border-b border-[var(--border)]">
                          {course.thumbnail_url ? (
                            <img
                              src={course.thumbnail_url}
                              alt={course.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-[var(--text-faint)]">
                              <BookMarkIcon className="h-7 w-7" />
                            </div>
                          )}
                          <span className="absolute bottom-2 right-2 rounded bg-[var(--strong-bg)] px-2 py-0.5 font-sans text-xs text-[var(--strong-fg)]">
                            {course.video_count} lessons
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-4">
                          <p className="font-sans text-xs uppercase tracking-wider text-[var(--text-muted)] mb-1 truncate">
                            {course.channel_name}
                          </p>
                          <h3 className="font-serif-display text-lg font-medium text-[var(--text-primary)] line-clamp-2 mb-4">
                            {course.title}
                          </h3>

                          <div className="mt-auto space-y-3">
                            <div>
                              <div className="flex justify-between font-sans text-xs text-[var(--text-secondary)] mb-1.5">
                                <span>
                                  {completed}/{course.video_count} ({pct}%)
                                </span>
                                <span>{formatDuration(remainingSec)} left</span>
                              </div>
                              <div className="h-1.5 w-full rounded-sm bg-[var(--track)] overflow-hidden">
                                <div
                                  className="h-full bg-[var(--success)]"
                                  style={{ width: pct + "%" }}
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pt-2">
                              <button
                                onClick={() =>
                                  navigate("/course/" + course.course_id)
                                }
                                className="flex-1 flex items-center justify-center gap-2 rounded-md bg-[var(--strong-bg)] py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--strong-fg)] hover:bg-[var(--strong-hover)] cursor-pointer"
                              >
                                <PlayIcon className="h-3 w-3" />
                                {completed > 0 ? "Continue" : "Open Course"}
                              </button>
                              <button
                                onClick={() => handleUnenroll(course.course_id)}
                                title="Remove from library"
                                data-icon-button
                                className="rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] p-2 text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden divide-y divide-[var(--border)]">
                  {filteredCourses.map((course, idx) => {
                    const completed = Number(course.completed_lessons || 0);
                    const pct =
                      course.video_count > 0
                        ? Math.round((completed / course.video_count) * 100)
                        : 0;
                    const remainingSec = Math.max(
                      0,
                      course.total_duration_sec -
                        Number(course.watched_duration_sec || 0)
                    );

                    return (
                      <div
                        key={course.course_id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-[var(--surface-hover)]"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <span className="font-sans text-xs text-[var(--text-faint)] pt-1">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <div className="min-w-0">
                            <button
                              onClick={() =>
                                navigate("/course/" + course.course_id)
                              }
                              className="text-left font-serif-display text-base font-medium text-[var(--text-primary)] hover:text-[var(--accent)] line-clamp-1 cursor-pointer"
                            >
                              {course.title}
                            </button>
                            <p className="text-xs text-[var(--text-muted)] mt-0.5">
                              {course.channel_name} / {course.video_count} lessons
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-5 shrink-0">
                          <div className="w-36 hidden md:block">
                            <div className="flex justify-between font-sans text-xs text-[var(--text-secondary)] mb-1">
                              <span>{pct}%</span>
                              <span>{formatDuration(remainingSec)}</span>
                            </div>
                            <div className="h-1.5 w-full rounded-sm bg-[var(--track)] overflow-hidden">
                              <div
                                className="h-full bg-[var(--success)]"
                                style={{ width: pct + "%" }}
                              />
                            </div>
                          </div>

                          <button
                            onClick={() =>
                              navigate("/course/" + course.course_id)
                            }
                            className="rounded-md bg-[var(--strong-bg)] px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--strong-fg)] hover:bg-[var(--strong-hover)] cursor-pointer"
                          >
                            Open
                          </button>

                          <button
                            onClick={() => handleUnenroll(course.course_id)}
                            title="Remove from library"
                            data-icon-button
                            className="rounded-md p-1.5 text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-12">
        <div className="w-full flex items-center justify-between px-6 lg:px-10 py-4 text-xs text-[var(--text-muted)]">
          <span className="font-sans">CourseTube</span>
          <div className="flex items-center gap-5">
            <Link to="/terms" className="hover:text-[var(--text-primary)] underline underline-offset-4">
              Terms of Service
            </Link>
            <Link to="/privacy" className="hover:text-[var(--text-primary)] underline underline-offset-4">
              Privacy Policy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
