import { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "../../lib/format";
import { CheckIcon, SearchIcon, SyncIcon } from "../Icons";
import type { Lesson, LessonProgress } from "../../types";

interface CurriculumSidebarProps {
  lessons: Lesson[];
  progressMap: Record<string, LessonProgress>;
  activeLessonId: string | null;
  onSelectLesson: (lesson: Lesson) => void;
  onToggleComplete: (lesson: Lesson) => void;
  onSyncPlaylist: () => void;
  syncing: boolean;
}

export function CurriculumSidebar({
  lessons,
  progressMap,
  activeLessonId,
  onSelectLesson,
  onToggleComplete,
  onSyncPlaylist,
  syncing,
}: CurriculumSidebarProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "incomplete" | "completed">(
    "all"
  );
  const activeRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [activeLessonId]);

  const completedCount = useMemo(
    () => lessons.filter((l) => progressMap[l.id]?.is_completed).length,
    [lessons, progressMap]
  );

  const pct =
    lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lessons.filter((lesson) => {
      const done = Boolean(progressMap[lesson.id]?.is_completed);
      if (filter === "completed" && !done) return false;
      if (filter === "incomplete" && done) return false;
      if (q && !lesson.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [lessons, progressMap, query, filter]);

  const hasModules = useMemo(
    () => filteredLessons.some((l) => Boolean(l.module_name)),
    [filteredLessons]
  );

  const grouped = useMemo(() => {
    if (!hasModules) return [{ name: null, items: filteredLessons }];
    const groups: { name: string | null; items: Lesson[] }[] = [];
    for (const lesson of filteredLessons) {
      const mod = lesson.module_name || "General";
      const last = groups[groups.length - 1];
      if (last && last.name === mod) {
        last.items.push(lesson);
      } else {
        groups.push({ name: mod, items: [lesson] });
      }
    }
    return groups;
  }, [filteredLessons, hasModules]);

  return (
    <aside className="flex flex-col border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--surface)] h-[65vh] lg:h-full overflow-hidden">
      <div className="p-4 border-b border-[var(--border)] space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-medium text-[var(--text-primary)]">Syllabus</h2>
            <p className="font-sans text-xs text-[var(--text-muted)]">
              {completedCount} / {lessons.length} completed ({pct}%)
            </p>
          </div>
          <button
            onClick={onSyncPlaylist}
            disabled={syncing}
            title="Re-sync playlist from YouTube"
            className="flex items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-focus)] disabled:opacity-50 cursor-pointer"
          >
            <SyncIcon
              className={"h-3.5 w-3.5 " + (syncing ? "animate-spin" : "")}
            />
            Sync
          </button>
        </div>

        <div className="h-1.5 w-full rounded-sm bg-[var(--track)] overflow-hidden">
          <div className="h-full bg-[var(--success)]" style={{ width: pct + "%" }} />
        </div>

        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-faint)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search syllabus..."
            className="w-full rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-focus)] focus:bg-[var(--surface)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-3 rounded-md border border-[var(--border)] bg-[var(--page-bg)] p-0.5 gap-0.5">
          {(["all", "incomplete", "completed"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={
                "rounded py-1 text-xs font-medium capitalize cursor-pointer " +
                (filter === tab
                  ? "bg-[var(--strong-bg)] text-[var(--strong-fg)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")
              }
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredLessons.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-faint)]">
            No lessons match your filter.
          </div>
        ) : (
          grouped.map((group, gIdx) => (
            <div key={(group.name ?? "all") + "-" + gIdx} className="space-y-1">
              {group.name && (
                <div className="sticky top-0 z-10 rounded-md bg-[var(--surface-selected)] px-3 py-1.5 font-sans text-xs font-medium uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                  {group.name}
                </div>
              )}
              {group.items.map((lesson) => {
                const prog = progressMap[lesson.id];
                const isDone = Boolean(prog?.is_completed);
                const isActive = lesson.id === activeLessonId;
                const watchedPct =
                  !isDone && prog && lesson.duration_sec > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (prog.watched_seconds / lesson.duration_sec) * 100
                        )
                      )
                    : 0;

                return (
                  <div
                    key={lesson.id}
                    ref={isActive ? activeRowRef : null}
                    className={
                      "flex items-start gap-3 rounded-md px-3 py-2.5 " +
                      (isActive
                        ? "bg-[var(--surface-selected)]"
                        : "hover:bg-[var(--page-bg)]")
                    }
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleComplete(lesson);
                      }}
                      title={isDone ? "Mark incomplete" : "Mark complete"}
                      aria-label={isDone ? "Mark incomplete" : "Mark complete"}
                      className={
                        "mt-0.5 h-4 w-4 shrink-0 rounded border flex items-center justify-center font-sans text-[9px] cursor-pointer " +
                        (isDone
                          ? "border-[var(--success)] bg-[var(--success)] text-[var(--strong-fg)]"
                          : "border-[var(--border-muted)] bg-[var(--surface)] text-transparent hover:border-[var(--border-focus)]")
                      }
                    >
                      {isDone && <CheckIcon className="h-3 w-3" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectLesson(lesson)}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <p
                        className={
                          "text-xs leading-snug line-clamp-2 " +
                          (isActive
                            ? "font-semibold text-[var(--text-primary)]"
                            : isDone
                            ? "text-[var(--text-muted)]"
                            : "text-[var(--text-secondary)]")
                        }
                      >
                        <span className="font-sans text-[var(--text-faint)] mr-1.5">
                          {String(lesson.position).padStart(2, "0")}.
                        </span>
                        {lesson.title}
                      </p>

                      <div className="mt-1.5 flex items-center gap-2.5 font-sans text-xs text-[var(--text-muted)]">
                        {isActive && (
                          <span className="text-[var(--accent)] font-medium tracking-wider">
                            ACTIVE
                          </span>
                        )}
                        <span>{formatDuration(lesson.duration_sec)}</span>
                      </div>

                      {watchedPct > 0 && (
                        <div className="mt-1.5 h-1 w-full rounded-sm bg-[var(--border)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--accent)]"
                            style={{ width: watchedPct + "%" }}
                          />
                        </div>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
