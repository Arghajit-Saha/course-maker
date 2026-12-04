export interface DashboardCourse {
  course_id: string;
  youtube_playlist_id: string;
  title: string;
  channel_name: string;
  thumbnail_url: string | null;
  total_duration_sec: number;
  video_count: number;
  last_synced_at: string;
  enrolled_at: string;
  last_lesson_id: string | null;
  target_completion_date: string | null;
  completed_lessons: number;
  watched_duration_sec: number;
}

export interface Course {
  id: string;
  youtube_playlist_id: string;
  title: string;
  description: string | null;
  channel_name: string;
  thumbnail_url: string | null;
  total_duration_sec: number;
  video_count: number;
  last_synced_at: string;
}

export interface Lesson {
  id: string;
  course_id: string;
  youtube_video_id: string;
  title: string;
  position: number;
  module_name: string | null;
  duration_sec: number;
  is_embeddable: boolean;
  is_available: boolean;
  thumbnail_url: string | null;
}

export interface LessonProgress {
  lesson_id: string;
  watched_seconds: number;
  is_completed: boolean;
  completed_at: string | null;
}

export interface Note {
  id: string;
  lesson_id: string;
  timestamp_sec: number;
  content_markdown: string;
  created_at: string;
  updated_at: string;
}
