import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowUp, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ChatMessage, ChatResponse } from '@/lib/ai';

const MAX_CHARS = 2000;

const SUGGESTIONS = [
  "Who's carrying their team?",
  'What does the losing team need to win?',
  'Who choked the hardest?',
  'KD, predict the final score',
];

const THINKING_LINES = [
  'KD is sighing',
  'Reading the box score so you don\'t have to',
  'Finding someone to blame',
  'Rolling his eyes at the standings',
  'Preparing to be right again',
];

const storageKey = (competitionId: string) => `boast:analyst:${competitionId}`;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function loadHistory(competitionId: string): ChatMessage[] {
  try {
    const raw = sessionStorage.getItem(storageKey(competitionId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isRecord)
      .filter(m => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
      .map(m => ({ role: m.role as ChatMessage['role'], text: m.text as string }));
  } catch {
    return [];
  }
}

function saveHistory(competitionId: string, messages: ChatMessage[]) {
  try {
    if (messages.length) sessionStorage.setItem(storageKey(competitionId), JSON.stringify(messages));
    else sessionStorage.removeItem(storageKey(competitionId));
  } catch {
    // Storage full or blocked: history just won't survive a reload.
  }
}

/** Plain-text renderer: paragraphs, line breaks, and "- " lines as a list. No markdown. */
function ReplyText({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];

  const flushPara = () => {
    if (!para.length) return;
    const lines = para;
    blocks.push(
      <p key={`p${blocks.length}`}>
        {lines.map((l, i) => (
          <React.Fragment key={i}>
            {i > 0 && <br />}
            {l}
          </React.Fragment>
        ))}
      </p>,
    );
    para = [];
  };
  const flushList = () => {
    if (!list.length) return;
    blocks.push(
      <ul key={`u${blocks.length}`} className="space-y-1.5">
        {list.map((item, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-primary" aria-hidden />
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };

  for (const rawLine of text.replace(/\*\*/g, '').split('\n')) {
    const line = rawLine.trimEnd();
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      flushPara();
      list.push(bullet[1]);
    } else if (!line.trim()) {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();

  return <div className="space-y-3">{blocks}</div>;
}

function ThinkingIndicator() {
  const [i, setI] = useState(() => Math.floor(Math.random() * THINKING_LINES.length));
  useEffect(() => {
    const id = window.setInterval(() => setI(n => (n + 1) % THINKING_LINES.length), 2400);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="flex items-center gap-3 py-1" role="status" aria-live="polite">
      <span className="flex items-center gap-1" aria-hidden>
        {[0, 1, 2].map(d => (
          <span
            key={d}
            className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary"
            style={{ animationDelay: `${d * 200}ms` }}
          />
        ))}
      </span>
      <span key={i} className="animate-in fade-in-0 text-sm text-muted-foreground duration-500">
        {THINKING_LINES[i]}
      </span>
    </div>
  );
}

function ModelLabel() {
  return (
    <p className="eyebrow mb-1.5 flex items-center gap-1.5 text-primary">
      <Sparkles className="h-3 w-3" />
      KD
    </p>
  );
}

interface AnalystChatProps {
  competitionId: string;
  className?: string;
}


// Server accepts at most 30 messages; send the most recent ones, starting on a user turn.
function trimHistory(history: ChatMessage[]): ChatMessage[] {
  let recent = history.slice(-29);
  while (recent.length > 1 && recent[0].role !== 'user') recent = recent.slice(1);
  return recent.map((m) => ({ ...m, text: m.text.slice(0, 2000) }));
}

const AnalystChat = ({ competitionId, className }: AnalystChatProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory(competitionId));
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Switch history when the competition changes.
  useEffect(() => {
    setMessages(loadHistory(competitionId));
    setError(null);
  }, [competitionId]);

  // Auto-scroll to the newest message.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, pending, error]);

  // Auto-grow the composer up to a few lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  const request = useCallback(
    async (history: ChatMessage[]) => {
      setPending(true);
      setError(null);
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ competitionId, messages: trimHistory(history) }),
        });
        let body: unknown = null;
        try {
          body = await res.json();
        } catch {
          body = null;
        }
        if (!res.ok) {
          const msg = isRecord(body) && typeof body.error === 'string' ? body.error : `Request failed (${res.status})`;
          throw new Error(msg);
        }
        const reply = isRecord(body) && typeof body.reply === 'string' ? (body as unknown as ChatResponse).reply : '';
        if (!reply.trim()) throw new Error('KD left you on read. Try again.');
        const next: ChatMessage[] = [...history, { role: 'model', text: reply.trim() }];
        // Persist even if the user switched tabs mid-request, so the answer is waiting when they return.
        saveHistory(competitionId, next);
        if (mounted.current) setMessages(next);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Something went wrong.';
        if (mounted.current) {
          setError(msg === 'Failed to fetch' ? 'Could not reach KD. Check your connection and try again.' : msg);
        }
      } finally {
        if (mounted.current) setPending(false);
      }
    },
    [competitionId],
  );

  const send = (text: string) => {
    const trimmed = text.trim().slice(0, MAX_CHARS);
    if (!trimmed || pending) return;
    // If the previous question failed, replace it rather than stacking unanswered questions.
    const base = messages.length && messages[messages.length - 1].role === 'user' ? messages.slice(0, -1) : messages;
    const history: ChatMessage[] = [...base, { role: 'user', text: trimmed }];
    setMessages(history);
    saveHistory(competitionId, history);
    setDraft('');
    void request(history);
  };

  const retry = () => {
    if (pending || !messages.length || messages[messages.length - 1].role !== 'user') return;
    void request(messages);
  };

  const clear = () => {
    setMessages([]);
    setError(null);
    saveHistory(competitionId, []);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  };

  const empty = messages.length === 0 && !pending;
  const canRetry = !!error && messages.length > 0 && messages[messages.length - 1].role === 'user';
  const nearLimit = draft.length > MAX_CHARS * 0.85;

  return (
    <div className={cn('surface flex h-[min(70vh,640px)] min-h-[420px] flex-col overflow-hidden', className)}>
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10">
            <Sparkles className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">KD</p>
            <p className="truncate text-xs text-muted-foreground">Knows every score. Thinks you're all washed.</p>
          </div>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clear} disabled={pending} className="h-8 shrink-0 text-muted-foreground">
            <Trash2 className="h-4 w-4" />
            Clear
          </Button>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
        {empty ? (
          <div className="flex h-full flex-col justify-end gap-5">
            <div>
              <p className="eyebrow">Ask KD</p>
              <p className="mt-1.5 text-xl font-semibold tracking-tight">Go on. Ask KD something.</p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                He'll tell you who's carrying, who's washed, and why your team is losing. He won't be nice about it.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="group flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 px-3.5 py-2.5 text-left text-sm transition-colors hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>{s}</span>
                  <ArrowUp className="h-4 w-4 shrink-0 rotate-45 text-muted-foreground transition-colors group-hover:text-primary" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="flex justify-end animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
                  <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-primary/20 bg-primary/10 px-3.5 py-2 text-[15px] leading-relaxed text-foreground">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="max-w-[92%] animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
                  <ModelLabel />
                  <div className="break-words rounded-2xl rounded-tl-md bg-surface-2 px-4 py-3 text-[15px] leading-relaxed text-foreground/90">
                    <ReplyText text={m.text} />
                  </div>
                </div>
              ),
            )}

            {pending && (
              <div className="max-w-[92%]">
                <ModelLabel />
                <div className="rounded-2xl rounded-tl-md bg-surface-2 px-4 py-2.5">
                  <ThinkingIndicator />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">KD couldn’t be bothered</p>
                  <p className="mt-0.5 break-words text-destructive/90">{error}</p>
                </div>
                {canRetry && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={retry}
                    className="h-8 shrink-0 border-destructive/30 bg-transparent text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Retry
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        className="border-t border-border bg-card p-3"
        onSubmit={e => {
          e.preventDefault();
          send(draft);
        }}
      >
        <div className="flex items-end gap-2 rounded-xl border border-border bg-background px-3 py-2 transition-colors focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={e => setDraft(e.target.value.slice(0, MAX_CHARS))}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={MAX_CHARS}
            placeholder="Ask KD about a team, a player, or the odds"
            aria-label="Message KD"
            className="max-h-40 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-[15px] leading-6 placeholder:text-muted-foreground focus:outline-none"
          />
          <Button
            type="submit"
            size="icon"
            disabled={pending || !draft.trim()}
            className="h-8 w-8 shrink-0 rounded-lg"
            aria-label="Send"
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-muted-foreground">
          <span className="hidden sm:inline">Enter to send, Shift + Enter for a new line</span>
          <span className="sm:hidden">Answers use live results</span>
          <span className={cn('font-mono tabular', nearLimit ? 'text-warning' : 'opacity-0', draft.length >= MAX_CHARS && 'text-destructive')}>
            {draft.length}/{MAX_CHARS}
          </span>
        </div>
      </form>
    </div>
  );
};

export default AnalystChat;
