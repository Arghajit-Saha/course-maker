import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { formatDuration } from "../lib/format";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  SidebarIcon,
} from "../components/Icons";
import { WorkspaceSkeleton } from "../components/Skeleton";
import { ThemePicker } from "../components/ThemePicker";
import {
  YouTubePlayer,
  type YouTubePlayerHandle,
} from "../components/player/YouTubePlayer";
import { CurriculumSidebar } from "../components/course/CurriculumSidebar";
import {
  NotesPanel,
  type NotesPanelHandle,
} from "../components/course/NotesPanel";
import type { Course, Lesson, LessonProgress } from "../types";

export function CourseWorkspacePage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { user } = useAuth();
  const userId = user?.id;

  const playerRef = useRef<YouTubePlayerHandle | null>(null);
  const notesRef = useRef<NotesPanelHandle | null>(null);
  const lastSavedAtRef = useRef<number>(0);

  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progressMap, setProgressMap] = useState<
    Record<string, LessonProgress>
  >({});
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [targetDate, setTargetDate] = useState<string>("");

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [activeTab, setActiveTab] = useState<"notes" | "overview">("notes");

  const loadWorkspace = useCallback(async () => {
    if (!courseId || !userId) return;
    setLoading(true);
    setError(null);

    try {
      const [courseRes, lessonsRes, progressRes, enrollRes] = await Promise.all(
        [
          supabase.from("courses").select("*").eq("id", courseId).single(),
          supabase
            .from("lessons")
            .select("*")
            .eq("course_id", courseId)
            .eq("is_available", true)
            .order("position", { ascending: true }),
          supabase
            .from("lesson_progress")
            .select("lesson_id, watched_seconds, is_completed, completed_at")
            .eq("course_id", courseId)
            .eq("user_id", userId),
          supabase
            .from("enrollments")
            .select("last_lesson_id, target_completion_date")
            .eq("course_id", courseId)
            .eq("user_id", userId)
            .maybeSingle(),
        ]
      );

      if (courseRes.error) throw courseRes.error;
      if (lessonsRes.error) throw lessonsRes.error;

      const loadedLessons = (lessonsRes.data as Lesson[]) ?? [];
      const pMap: Record<string, LessonProgress> = {};
      for (const p of (progressRes.data as LessonProgress[]) ?? []) {
        pMap[p.lesson_id] = p;
      }

      setCourse(courseRes.data as Course);
      setLessons(loadedLessons);
      setProgressMap(pMap);
      setTargetDate(enrollRes.data?.target_completion_date ?? "");

      setActiveLessonId((prev) => {
        if (prev && loadedLessons.some((l) => l.id === prev)) return prev;
        const lastId = enrollRes.data?.last_lesson_id;
        if (lastId && loadedLessons.some((l) => l.id === lastId)) return lastId;
        const firstIncomplete = loadedLessons.find(
          (l) => !pMap[l.id]?.is_completed
        );
        return firstIncomplete?.id ?? loadedLessons[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load course");
    } finally {
      setLoading(false);
    }
  }, [courseId, userId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeIndex = useMemo(
    () => lessons.findIndex((l) => l.id === activeLessonId),
    [lessons, activeLessonId]
  );
  const activeLesson = activeIndex >= 0 ? lessons[activeIndex] : null;
  const prevLesson = activeIndex > 0 ? lessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < lessons.length - 1
      ? lessons[activeIndex + 1]
      : null;

  const upsertProgress = useCallback(
    async (
      lessonId: string,
      watchedSeconds: number,
      isCompleted: boolean
    ) => {
      if (!courseId || !userId) return;

      const completedAt = isCompleted ? new Date().toISOString() : null;
      setProgressMap((prev) => ({
        ...prev,
        [lessonId]: {
          lesson_id: lessonId,
          watched_seconds: watchedSeconds,
          is_completed: isCompleted,
          completed_at: completedAt,
        },
      }));

      await supabase.from("lesson_progress").upsert(
        {
          user_id: userId,
          course_id: courseId,
          lesson_id: lessonId,
          watched_seconds: watchedSeconds,
          is_completed: isCompleted,
          completed_at: completedAt,
        },
        { onConflict: "user_id,lesson_id" }
      );
    },
    [courseId, userId]
  );

  const handleSelectLesson = useCallback(
    async (lesson: Lesson) => {
      if (activeLesson && playerRef.current) {
        const sec = playerRef.current.getCurrentTime();
        const existing = progressMap[activeLesson.id];
        if (sec > 0) {
          upsertProgress(
            activeLesson.id,
            sec,
            Boolean(existing?.is_completed)
          );
        }
      }

      setActiveLessonId(lesson.id);
      lastSavedAtRef.current = 0;

      if (courseId && userId) {
        await supabase
          .from("enrollments")
          .update({ last_lesson_id: lesson.id })
          .eq("course_id", courseId)
          .eq("user_id", userId);
      }
    },
    [activeLesson, progressMap, upsertProgress, courseId, userId]
  );

  const handleProgress = useCallback(
    (currentSec: number, durationSec: number, forceSave: boolean) => {
      if (!activeLesson) return;
      const existing = progressMap[activeLesson.id];
      const total = durationSec || activeLesson.duration_sec;
      const autoComplete = total > 0 && currentSec / total >= 0.9;
      const isCompleted = Boolean(existing?.is_completed) || autoComplete;

      const now = Date.now();
      const shouldSave =
        forceSave ||
        (autoComplete && !existing?.is_completed) ||
        now - lastSavedAtRef.current >= 15000;

      if (shouldSave) {
        lastSavedAtRef.current = now;
        upsertProgress(activeLesson.id, currentSec, isCompleted);
      }
    },
    [activeLesson, progressMap, upsertProgress]
  );

  const handleEnded = useCallback(() => {
    if (!activeLesson) return;
    upsertProgress(activeLesson.id, activeLesson.duration_sec, true);
    if (autoAdvance && nextLesson) {
      handleSelectLesson(nextLesson);
    }
  }, [
    activeLesson,
    autoAdvance,
    nextLesson,
    upsertProgress,
    handleSelectLesson,
  ]);

  const handleToggleComplete = useCallback(
    (lesson: Lesson) => {
      const existing = progressMap[lesson.id];
      const nextCompleted = !existing?.is_completed;
      const sec = nextCompleted
        ? lesson.duration_sec
        : existing?.watched_seconds ?? 0;
      upsertProgress(lesson.id, sec, nextCompleted);
    },
    [progressMap, upsertProgress]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if ((e.key === "d" || e.key === "D") && activeLesson) {
        e.preventDefault();
        handleToggleComplete(activeLesson);
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setActiveTab("notes");
        setTimeout(() => notesRef.current?.focusInput(), 20);
      } else if (e.shiftKey && e.key === "ArrowRight" && nextLesson) {
        e.preventDefault();
        handleSelectLesson(nextLesson);
      } else if (e.shiftKey && e.key === "ArrowLeft" && prevLesson) {
        e.preventDefault();
        handleSelectLesson(prevLesson);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeLesson,
    prevLesson,
    nextLesson,
    handleToggleComplete,
    handleSelectLesson,
  ]);

  const handleSyncPlaylist = async () => {
    if (!course) return;
    setSyncing(true);
    setError(null);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke(
        "import-playlist",
        {
          body: {
            playlistUrl: course.youtube_playlist_id,
            forceSync: true,
          },
        }
      );
      if (fnErr) throw new Error(fnErr.message);
      if (data?.error) throw new Error(data.error);
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sync playlist");
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveTargetDate = async (dateStr: string) => {
    setTargetDate(dateStr);
    if (!courseId || !userId) return;
    await supabase
      .from("enrollments")
      .update({ target_completion_date: dateStr || null })
      .eq("course_id", courseId)
      .eq("user_id", userId);
  };

  const remainingDurationSec = useMemo(() => {
    return lessons.reduce((sum, l) => {
      const p = progressMap[l.id];
      if (p?.is_completed) return sum;
      const watched = Math.min(p?.watched_seconds ?? 0, l.duration_sec);
      return sum + Math.max(0, l.duration_sec - watched);
    }, 0);
  }, [lessons, progressMap]);

  const dailyPaceLabel = useMemo(() => {
    if (!targetDate || remainingDurationSec <= 0) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(targetDate + "T00:00:00");
    const days = Math.ceil(
      (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (days <= 0) return "Target date has passed. Pick a future date.";
    const secPerDay = Math.ceil(remainingDurationSec / days);
    return (
      "Watch about " +
      formatDuration(secPerDay) +
      "/day for " +
      days +
      (days === 1 ? " day" : " days") +
      " to finish on time."
    );
  }, [targetDate, remainingDurationSec]);

  if (loading) {
    return <WorkspaceSkeleton />;
  }

  if (!course || !activeLesson) {
    return (
      <div className="min-h-screen bg-[var(--page-bg)] p-8 text-[var(--text-primary)]">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-4"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          Back to Library
        </Link>
        <p className="text-[var(--accent)] text-sm">
          {error ?? "Course or lessons not found."}
        </p>
      </div>
    );
  }

  const activeProgress = progressMap[activeLesson.id];
  const isActiveCompleted = Boolean(activeProgress?.is_completed);
  const startSeconds = isActiveCompleted
    ? 0
    : activeProgress?.watched_seconds ?? 0;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[var(--page-bg)] text-[var(--text-primary)] lg:overflow-hidden">
      <header className="h-14 shrink-0 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/dashboard"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] text-[var(--text-primary)] hover:border-[var(--border-focus)]"
            title="Back to Library"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-medium text-[var(--text-primary)] truncate">
              {course.title}
            </h1>
            <p className="font-sans text-xs text-[var(--text-muted)] truncate">
              {course.channel_name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <ThemePicker />
          <label className="hidden sm:flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={autoAdvance}
              onChange={(e) => setAutoAdvance(e.target.checked)}
              className="accent-[var(--strong-bg)] rounded"
            />
            Auto-next
          </label>
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            title="Toggle syllabus (T)"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-focus)] cursor-pointer"
          >
            <SidebarIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {sidebarOpen ? "Focus" : "Syllabus"}
            </span>
          </button>
        </div>
      </header>

      <div
        className={
          "flex-1 grid lg:overflow-hidden " +
          (sidebarOpen
            ? "grid-cols-1 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px]"
            : "grid-cols-1")
        }
      >
        <div className="lg:overflow-y-auto px-4 sm:px-6 lg:px-8 py-5">
          <div className="w-full space-y-6">
            {error && (
              <div className="rounded-md border border-[var(--accent)] bg-[var(--danger-soft)] px-4 py-2.5 text-xs text-[var(--danger-text)]">
                {error}
              </div>
            )}

            <YouTubePlayer
              ref={playerRef}
              videoId={activeLesson.youtube_video_id}
              isEmbeddable={activeLesson.is_embeddable}
              startSeconds={startSeconds}
              onProgress={handleProgress}
              onEnded={handleEnded}
            />

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
              <div className="min-w-0 space-y-1">
                <p className="font-sans text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
                  Lesson {String(activeLesson.position).padStart(2, "0")} /{" "}
                  {String(lessons.length).padStart(2, "0")}
                  {activeLesson.module_name
                    ? " / " + activeLesson.module_name
                    : ""}
                </p>
                <h2 className="text-xl sm:text-2xl font-medium text-[var(--text-primary)] leading-snug">
                  {activeLesson.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => prevLesson && handleSelectLesson(prevLesson)}
                  disabled={!prevLesson}
                  title="Previous lesson (Shift+Left)"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-focus)] disabled:opacity-40 cursor-pointer"
                >
                  <ArrowLeftIcon className="h-3.5 w-3.5" />
                  Prev
                </button>

                <button
                  onClick={() => handleToggleComplete(activeLesson)}
                  title="Toggle complete (D)"
                  className={
                    "rounded-md px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] cursor-pointer " +
                    (isActiveCompleted
                      ? "border border-[var(--success)] bg-[var(--success-soft)] text-[var(--success-text)]"
                      : "bg-[var(--strong-bg)] text-[var(--strong-fg)] hover:bg-[var(--strong-hover)]")
                  }
                >
                  {isActiveCompleted ? "Completed" : "Mark Complete"}
                </button>

                <button
                  onClick={() => nextLesson && handleSelectLesson(nextLesson)}
                  disabled={!nextLesson}
                  title="Next lesson (Shift+Right)"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-control)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-focus)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-5 pb-10">
              <div className="flex items-center justify-between border-b border-[var(--border)]">
                <div className="flex gap-6">
                  <button
                    onClick={() => setActiveTab("notes")}
                    className={
                      "pb-2.5 text-xs font-semibold uppercase tracking-[0.12em] border-b-2 cursor-pointer " +
                      (activeTab === "notes"
                        ? "border-[var(--border-focus)] text-[var(--text-primary)]"
                        : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]")
                    }
                  >
                    Study Notes
                  </button>
                  <button
                    onClick={() => setActiveTab("overview")}
                    className={
                      "pb-2.5 text-xs font-semibold uppercase tracking-[0.12em] border-b-2 cursor-pointer " +
                      (activeTab === "overview"
                        ? "border-[var(--border-focus)] text-[var(--text-primary)]"
                        : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]")
                    }
                  >
                    Overview & Pace
                  </button>
                </div>

                <span className="hidden md:inline font-sans text-xs text-[var(--text-faint)] pb-2">
                  Keys: Space play / J,L seek / M mute / D complete / N note / T focus
                </span>
              </div>

              {activeTab === "notes" && userId ? (
                <NotesPanel
                  ref={notesRef}
                  lessonId={activeLesson.id}
                  lessonTitle={activeLesson.title}
                  userId={userId}
                  getCurrentTime={() => playerRef.current?.getCurrentTime() ?? 0}
                  onSeekTo={(sec) => playerRef.current?.seekTo(sec)}
                />
              ) : (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-md border border-[var(--border)] bg-[var(--page-bg)] p-4">
                    <div className="space-y-1">
                      <p className="font-sans text-xs font-medium uppercase tracking-wider text-[var(--text-primary)]">
                        Target Completion Date
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {dailyPaceLabel ??
                          "Remaining watch time: " +
                            formatDuration(remainingDurationSec) +
                            ". Set a target date to calculate your daily study pace."}
                      </p>
                    </div>
                    <input
                      type="date"
                      value={targetDate}
                      onChange={(e) => handleSaveTargetDate(e.target.value)}
                      className="rounded-md border border-[var(--border-control)] bg-[var(--surface)] px-3 py-1.5 font-sans text-xs text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <h3 className="font-sans text-xs uppercase tracking-wider text-[var(--text-muted)] mb-2">
                      Course Description
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                      {course.description?.trim() ||
                        "No playlist description provided by the creator."}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {sidebarOpen && (
          <CurriculumSidebar
            lessons={lessons}
            progressMap={progressMap}
            activeLessonId={activeLesson.id}
            onSelectLesson={handleSelectLesson}
            onToggleComplete={handleToggleComplete}
            onSyncPlaylist={handleSyncPlaylist}
            syncing={syncing}
          />
        )}
      </div>
    </div>
  );
}
