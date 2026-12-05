import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "./supabase";

interface ImportPlaylistResult {
  courseId?: string;
  error?: string;
}

function getErrorDetails(body: string) {
  if (!body) return "";

  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === "object" && parsed !== null) {
      const payload = parsed as Record<string, unknown>;
      const message = payload.message ?? payload.error;
      if (typeof message === "string") return message;
    }
  } catch {
    // Keep the response text when the function does not return JSON.
  }

  return body;
}

export async function importPlaylist(
  playlistUrl: string,
  forceSync: boolean
): Promise<ImportPlaylistResult> {
  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) {
    throw new Error("Your session has expired. Sign in again and retry.");
  }

  let session = sessionData.session;
  if (
    session.expires_at &&
    session.expires_at * 1000 <= Date.now() + 60_000
  ) {
    const { data, error } = await supabase.auth.refreshSession();
    if (error) {
      throw new Error(
        `Your session could not be refreshed: ${error.message}. Sign in again and retry.`
      );
    }
    if (!data.session) {
      throw new Error("Your session has expired. Sign in again and retry.");
    }
    session = data.session;
  }

  const { data, error } = await supabase.functions.invoke<ImportPlaylistResult>(
    "import-playlist",
    {
      body: { playlistUrl, forceSync },
      headers: { Authorization: `Bearer ${session.access_token}` },
    }
  );

  if (error instanceof FunctionsHttpError) {
    const response = error.context;
    const details =
      response instanceof Response
        ? getErrorDetails(await response.clone().text())
        : "";
    const status =
      response instanceof Response ? response.status : "unknown";

    if (status === 401) {
      throw new Error(
        `Playlist request was rejected (401). Sign out and back in, then retry. If it continues, the deployed import-playlist function may be rejecting this project's user JWT.${details ? ` Details: ${details}` : ""}`
      );
    }

    throw new Error(
      `Playlist request failed (${status}).${details ? ` ${details}` : ""}`
    );
  }

  if (error) throw error;
  if (!data) throw new Error("The playlist function returned an empty response.");
  if (data.error) throw new Error(data.error);

  return data;
}
