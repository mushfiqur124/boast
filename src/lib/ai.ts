// Shared contract between the /api/chat and /api/take serverless functions and the UI.
// All AI text is plain prose: no emojis, no markdown headings.

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

// POST /api/chat  body: { competitionId: string, messages: ChatMessage[] } (last message is the user's)
// 200 -> { reply: string }
// 4xx/5xx -> { error: string }
export interface ChatResponse {
  reply: string;
}

// Commentary card shown at the top of the Standings tab.
export interface TakeContent {
  headline: string; // one punchy line about the state of play
  lines: string[]; // 2-3 short commentator lines (lead, momentum, someone to watch / someone slipping)
}

// POST /api/take  body: { competitionId: string, force?: boolean }
// 200 -> { content: TakeContent, created_at: string, cached: boolean }
//   Cached per competition; only regenerated when results change (or force).
// 409 -> { error } when nothing is scored yet (UI should show a quiet placeholder, not an error)
// 4xx/5xx -> { error: string }
export interface TakeResponse {
  content: TakeContent;
  created_at: string;
  cached: boolean;
}
