import {
  FormEvent,
  KeyboardEvent,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import ReactMarkdown from "react-markdown";
import { supabase } from "../../lib/supabase";
import { formatTimestamp } from "../../lib/format";
import { ClockIcon, DownloadIcon, EditIcon, TrashIcon } from "../Icons";
import { NotesSkeleton } from "../Skeleton";
import type { Note } from "../../types";

export interface NotesPanelHandle {
  focusInput: () => void;
}

interface NotesPanelProps {
  lessonId: string;
  lessonTitle: string;
  userId: string;
  getCurrentTime: () => number;
  onSeekTo: (seconds: number) => void;
}

export const NotesPanel = forwardRef<NotesPanelHandle, NotesPanelProps>(
  function NotesPanel(
    { lessonId, lessonTitle, userId, getCurrentTime, onSeekTo },
    ref
  ) {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const [notes, setNotes] = useState<Note[]>([]);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState("");
    const [capturedSec, setCapturedSec] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [editingId, setEditingId] = useState<string | null>(null);
    const [editDraft, setEditDraft] = useState("");

    useImperativeHandle(ref, () => ({
      focusInput: () => {
        textareaRef.current?.focus();
      },
    }));

    useEffect(() => {
      let active = true;
      setLoading(true);
      setDraft("");
      setCapturedSec(null);
      setEditingId(null);

      supabase
        .from("notes")
        .select("*")
        .eq("lesson_id", lessonId)
        .eq("user_id", userId)
        .order("timestamp_sec", { ascending: true })
        .then(({ data }) => {
          if (!active) return;
          setNotes((data as Note[]) ?? []);
          setLoading(false);
        });

      return () => {
        active = false;
      };
    }, [lessonId, userId]);

    const saveNewNote = async () => {
      if (!draft.trim() || saving) return;
      setSaving(true);

      const timestampSec = capturedSec ?? getCurrentTime();
      const { data, error } = await supabase
        .from("notes")
        .insert({
          user_id: userId,
          lesson_id: lessonId,
          timestamp_sec: timestampSec,
          content_markdown: draft.trim(),
        })
        .select("*")
        .single();

      if (!error && data) {
        setNotes((prev) =>
          [...prev, data as Note].sort(
            (a, b) => a.timestamp_sec - b.timestamp_sec
          )
        );
        setDraft("");
        setCapturedSec(null);
      }
      setSaving(false);
    };

    const handleSubmit = (e: FormEvent) => {
      e.preventDefault();
      saveNewNote();
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        saveNewNote();
      }
    };

    const handleSaveEdit = async (noteId: string) => {
      if (!editDraft.trim()) return;
      const { data, error } = await supabase
        .from("notes")
        .update({ content_markdown: editDraft.trim() })
        .eq("id", noteId)
        .select("*")
        .single();

      if (!error && data) {
        setNotes((prev) =>
          prev.map((n) => (n.id === noteId ? (data as Note) : n))
        );
        setEditingId(null);
      }
    };

    const handleDelete = async (noteId: string) => {
      const { error } = await supabase.from("notes").delete().eq("id", noteId);
      if (!error) {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
      }
    };

    const handleExportMarkdown = () => {
      if (notes.length === 0) return;
      const md = [
        "# " + lessonTitle,
        "",
        ...notes.map(
          (n) =>
            "### [" +
            formatTimestamp(n.timestamp_sec) +
            "]\n\n" +
            n.content_markdown +
            "\n"
        ),
      ].join("\n");

      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50) +
        "-notes.md";
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-xs uppercase tracking-wider text-[var(--text-muted)]">
              New Note (Markdown / Ctrl+Enter to save)
            </span>
            <button
              type="button"
              onClick={() => setCapturedSec(getCurrentTime())}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-2.5 py-1 font-sans text-xs text-[var(--text-primary)] hover:border-[var(--border-focus)] cursor-pointer"
            >
              <ClockIcon className="h-3.5 w-3.5" />
              {capturedSec !== null
                ? "Pinned @ " + formatTimestamp(capturedSec)
                : "Pin Current Time"}
            </button>
          </div>

          <textarea
            ref={textareaRef}
            rows={3}
            value={draft}
            onFocus={() => {
              if (capturedSec === null) setCapturedSec(getCurrentTime());
            }}
            onKeyDown={handleKeyDown}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Capture a concept, timestamped definition, or code snippet..."
            className="w-full rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--border-focus)] focus:bg-[var(--surface)] focus:outline-none resize-y"
          />

          <div className="flex items-center justify-between">
            {notes.length > 0 ? (
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                Export .md ({notes.length})
              </button>
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={saving || !draft.trim()}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--strong-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Note"}
            </button>
          </div>
        </form>

        {loading ? (
          <NotesSkeleton />
        ) : notes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-control)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
            No notes recorded for this lesson yet. Press{" "}
            <kbd className="rounded border border-[var(--border-control)] bg-[var(--page-bg)] px-1.5 py-0.5 font-sans text-xs text-[var(--text-primary)]">
              N
            </kbd>{" "}
            anytime to start taking notes.
          </div>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <div
                key={note.id}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onSeekTo(note.timestamp_sec)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--page-bg)] px-2 py-0.5 font-sans text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <ClockIcon className="h-3 w-3" />
                    {formatTimestamp(note.timestamp_sec)}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(note.id);
                        setEditDraft(note.content_markdown);
                      }}
                      title="Edit note"
                      data-icon-button
                      className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <EditIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(note.id)}
                      title="Delete note"
                      data-icon-button
                      className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {editingId === note.id ? (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={3}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] p-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-md border border-[var(--border-control)] bg-[var(--page-bg)] px-3 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--border-focus)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(note.id)}
                        className="rounded-md bg-[var(--strong-bg)] px-3 py-1 text-xs font-medium text-[var(--strong-fg)] hover:bg-[var(--strong-hover)] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                    <ReactMarkdown>{note.content_markdown}</ReactMarkdown>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
);
