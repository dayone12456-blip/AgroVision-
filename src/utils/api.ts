const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';

/**
 * Resolves an API path against the current origin (or optional VITE_API_BASE_URL
 * if the frontend and backend are ever hosted separately).
 */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

/**
 * Safely parses an API response as JSON. Never throws cryptic SyntaxErrors like
 * `Unexpected token 'T'` or `Unexpected token '<'` when a host returns a plain-text
 * or HTML error page instead of JSON.
 */
export async function readApiJson<T extends Record<string, unknown>>(
  resp: Response,
  fallbackError: string
): Promise<T> {
  const rawText = await resp.text();
  const contentType = resp.headers.get('content-type') || '';

  let parsed: Record<string, unknown> | null = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!parsed) {
    if (resp.status === 404) {
      throw new Error(
        `API endpoint not found (404). Make sure the serverless /api routes are deployed and GEMINI_API_KEY is configured in your host environment variables.`
      );
    }
    if (resp.status === 413) {
      throw new Error('Uploaded image is too large for the server. Please select a smaller photograph.');
    }
    if (resp.status === 504 || resp.status === 502) {
      throw new Error(`The analysis server timed out or returned an invalid gateway response (${resp.status}). Please try again.`);
    }
    if (contentType.includes('text/html') || rawText.trim().startsWith('<')) {
      throw new Error(
        `Server returned an HTML page instead of JSON (HTTP ${resp.status}). Check that the /api backend route is deployed properly.`
      );
    }
    throw new Error(
      `${fallbackError} (HTTP ${resp.status}${rawText.trim() ? `: ${rawText.trim().slice(0, 120)}` : ''})`
    );
  }

  if (!resp.ok) {
    const serverMsg = typeof parsed.error === 'string' && parsed.error.trim() ? parsed.error : fallbackError;
    throw new Error(serverMsg);
  }

  return parsed as T;
}
