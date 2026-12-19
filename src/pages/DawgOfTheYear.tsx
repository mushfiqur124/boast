// /dawg/:code — Dawg of the Year setup and show launcher.
// Paste the Google Form's responses sheet, add people who aren't on a team, sort out any vote
// names that didn't match, set how each category counts, then Generate and run the show.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Camera, ImageOff, Loader2, Play, Plus, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { CompetitionTheme } from '@/components/theme/theme';
import { Avatar } from '@/components/avatar/Avatar';
import { AvatarEditor } from '@/components/avatar/AvatarEditor';
import { parseTraits, registerTeamColors, type AvatarTraits } from '@/components/avatar/traits';
import { DawgShow } from '@/components/dawg/DawgShow';
import {
  IGNORE, computeResult, fetchResponses, isSheetsLink, newId, normaliseName, weightOf,
  type DawgPerson, type DawgSettings, type IntroSlide, type Responses,
} from '@/lib/dawgAwards';

interface Competition { id: string; code: string; name: string; theme?: string | null; status: string }

const WEIGHTS: Array<{ value: string; label: string }> = [
  { value: '2', label: 'Counts double' },
  { value: '1', label: 'Counts' },
  { value: '0', label: 'Just for fun' },
  { value: '-1', label: 'Counts against' },
];

/** Shrink a photo to at most `max` px on its long side, as JPEG. */
async function shrinkPhoto(file: File, max = 720): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * k);
  canvas.height = Math.round(img.height * k);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not read that photo'))), 'image/jpeg', 0.85));
}

export default function DawgOfTheYear() {
  const { code = '' } = useParams();
  const [competition, setCompetition] = useState<Competition | null>(null);
  const [players, setPlayers] = useState<DawgPerson[]>([]);
  const [sheetUrl, setSheetUrl] = useState('');
  const [settings, setSettings] = useState<DawgSettings>({});
  const [responses, setResponses] = useState<Responses | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [showing, setShowing] = useState(false);
  const [peek, setPeek] = useState(false);
  const [newGuest, setNewGuest] = useState('');
  const [editing, setEditing] = useState<DawgPerson | null>(null);
  const loaded = useRef(false);

  // Load the competition, its players and any saved Dawg of the Year setup.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: comp } = await supabase.from('competitions').select('*').eq('code', code.toUpperCase()).maybeSingle();
      if (cancelled) return;
      if (!comp) {
        setLoading(false);
        return;
      }
      setCompetition(comp as Competition);
      const [{ data: teams }, { data: saved }] = await Promise.all([
        supabase.from('teams').select('id, name, participants (id, name, avatar)').eq('competition_id', comp.id).order('created_at'),
        supabase.from('dawg_awards').select('*').eq('competition_id', comp.id).maybeSingle(),
      ]);
      if (cancelled) return;
      registerTeamColors((teams ?? []).map(t => t.id));
      setPlayers(
        (teams ?? []).flatMap(t =>
          (t.participants ?? []).map(p => ({ id: p.id, name: p.name, avatar: p.avatar, teamId: t.id, teamName: t.name, guest: false })),
        ),
      );
      if (saved) {
        setSheetUrl(saved.sheet_url ?? '');
        setSettings((saved.settings as DawgSettings) ?? {});
        setResponses((saved.responses as unknown as Responses) ?? null);
        setFetchedAt(saved.fetched_at);
      }
      loaded.current = true;
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [code]);

  // Autosave the setup (debounced).
  useEffect(() => {
    if (!loaded.current || !competition) return;
    const t = window.setTimeout(async () => {
      const { error } = await supabase
        .from('dawg_awards')
        .upsert({ competition_id: competition.id, sheet_url: sheetUrl.trim() || null, settings: settings as unknown as Json, updated_at: new Date().toISOString() });
      if (error) toast({ title: 'Could not save', description: error.message, variant: 'destructive' });
    }, 600);
    return () => window.clearTimeout(t);
  }, [settings, sheetUrl, competition]);

  const people = useMemo<DawgPerson[]>(() => {
    const photos = settings.photos ?? {};
    const guests = (settings.guests ?? []).map(g => ({ id: g.id, name: g.name, avatar: g.avatar, teamId: null, teamName: null, guest: true }));
    return [...players, ...guests].map(p => ({ ...p, photo: photos[p.id] ?? null }));
  }, [players, settings.guests, settings.photos]);

  const result = useMemo(() => computeResult(responses, people, settings), [responses, people, settings]);
  const title = settings.title?.trim() || `Dawg of the Year ${new Date().getFullYear()}`;

  const patch = useCallback((p: Partial<DawgSettings> | ((s: DawgSettings) => Partial<DawgSettings>)) => {
    setSettings(s => ({ ...s, ...(typeof p === 'function' ? p(s) : p) }));
  }, []);

  const setCategory = (header: string, p: { include?: boolean; weight?: number; title?: string }) =>
    patch(s => ({ categories: { ...s.categories, [header]: { ...s.categories?.[header], ...p } } }));

  const generate = async () => {
    if (!competition) return;
    if (!isSheetsLink(sheetUrl)) {
      toast({ title: 'Paste the responses sheet link', description: 'In the Google Form, open Responses and click "View in Sheets", then copy that link.', variant: 'destructive' });
      return;
    }
    setFetching(true);
    try {
      const r = await fetchResponses(sheetUrl);
      if (!r.rows.length) throw new Error('That sheet has no responses yet.');
      const now = new Date().toISOString();
      setResponses(r);
      setFetchedAt(now);
      const { error } = await supabase
        .from('dawg_awards')
        .upsert({ competition_id: competition.id, sheet_url: sheetUrl.trim(), settings: settings as unknown as Json, responses: r as unknown as Json, fetched_at: now, updated_at: now });
      if (error) throw error;
      toast({ title: `${r.rows.length} ${r.rows.length === 1 ? 'response' : 'responses'} loaded` });
    } catch (e) {
      toast({ title: 'Could not load the sheet', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setFetching(false);
    }
  };

  const addGuest = (name: string, aliasKey?: string) => {
    const n = name.trim();
    if (!n) return;
    const id = newId();
    patch(s => ({
      guests: [...(s.guests ?? []), { id, name: n }],
      aliases: aliasKey ? { ...s.aliases, [aliasKey]: id } : s.aliases,
    }));
    setNewGuest('');
  };

  const removeGuest = (id: string) =>
    patch(s => ({
      guests: (s.guests ?? []).filter(g => g.id !== id),
      aliases: Object.fromEntries(Object.entries(s.aliases ?? {}).filter(([, v]) => v !== id)),
    }));

  const setAlias = (key: string, value: string) => patch(s => ({ aliases: { ...s.aliases, [key]: value } }));

  const saveGuestAvatar = (id: string, traits: AvatarTraits) =>
    patch(s => ({ guests: (s.guests ?? []).map(g => (g.id === id ? { ...g, avatar: traits } : g)) }));

  const uploadPhoto = async (person: DawgPerson, file: File) => {
    if (!competition) return;
    try {
      const blob = await shrinkPhoto(file);
      const path = `dawg/${competition.id}/${person.id}-${Date.now()}.jpg`;
      const { error } = await supabase.storage.from('assets').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
      const url = supabase.storage.from('assets').getPublicUrl(path).data.publicUrl;
      patch(s => ({ photos: { ...s.photos, [person.id]: url } }));
    } catch (e) {
      toast({ title: 'Photo upload failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    }
  };

  const clearPhoto = (id: string) => patch(s => ({ photos: Object.fromEntries(Object.entries(s.photos ?? {}).filter(([k]) => k !== id)) }));

  const moveCategory = (header: string, dir: -1 | 1) => {
    const order = result.allCategories.map(c => c.header);
    const i = order.indexOf(header);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    patch({ order });
  };

  const slides = settings.slides ?? [];
  const setSlides = (next: IntroSlide[]) => patch({ slides: next });

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center page-bg">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label="Loading" />
      </div>
    );
  }
  if (!competition) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 page-bg">
        <div className="surface max-w-sm p-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Competition not found</h1>
          <Button className="mt-6" onClick={() => (window.location.href = '/')}>Return to Home</Button>
        </div>
      </div>
    );
  }

  const canShow = result.categories.length > 0;
  const showPreview = peek;

  return (
    <div className="min-h-screen page-bg">
      <CompetitionTheme theme={competition.theme} />
      {showing && <DawgShow result={result} title={title} slides={slides} people={people} look={settings.pictures ?? 'photos'} onLookChange={v => patch({ pictures: v })} onExit={() => setShowing(false)} />}

      <div className="container mx-auto max-w-4xl space-y-6 px-4 py-8">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <Link to={`/competition/${competition.code}`} className="label inline-flex items-center gap-1.5 hover:text-foreground">
              <ArrowLeft className="h-3.5 w-3.5" /> {competition.name}
            </Link>
            <h1 className="mt-1.5 text-3xl font-semibold tracking-tight">Dawg of the Year</h1>
          </div>
          <Button size="lg" onClick={() => setShowing(true)} disabled={!canShow}>
            <Play className="h-4 w-4" /> Start the show
          </Button>
        </div>

        {/* 1. Responses */}
        <section className="surface space-y-4 p-5">
          <div>
            <h2 className="section-title">Votes</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              In the Google Form, open Responses and click View in Sheets. Share that sheet so anyone with the link can view, and paste its link here.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={sheetUrl} onChange={e => setSheetUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="Responses sheet link" />
            <Button onClick={generate} disabled={fetching || !sheetUrl.trim()} className="shrink-0">
              {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : responses ? <RefreshCw className="h-4 w-4" /> : null}
              {responses ? 'Refresh votes' : 'Generate'}
            </Button>
          </div>
          {responses && (
            <div className="flex flex-wrap gap-2">
              <span className="chip">{result.voters} {result.voters === 1 ? 'voter' : 'voters'}</span>
              <span className="chip">{result.categories.length} categories in the show</span>
              {fetchedAt && <span className="chip">Updated {new Date(fetchedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>}
            </div>
          )}
        </section>

        {/* 2. Names that didn't match anyone */}
        {result.unresolved.length > 0 && (
          <section className="surface space-y-4 p-5">
            <div>
              <h2 className="section-title">Names to sort out</h2>
              <p className="mt-1 text-sm text-muted-foreground">These names got votes but don't match anyone. Add them as a new person, match them to someone, or ignore them.</p>
            </div>
            <ul className="space-y-2">
              {result.unresolved.map(u => (
                <li key={u.key} className="score-row flex flex-wrap items-center gap-3 p-3">
                  <span className="min-w-0 flex-1 font-semibold">
                    {u.label} <span className="font-normal text-muted-foreground">({u.count} {u.count === 1 ? 'vote' : 'votes'})</span>
                  </span>
                  <Button size="sm" onClick={() => addGuest(u.label, u.key)}>
                    <UserPlus className="h-4 w-4" /> Add as new person
                  </Button>
                  <Select onValueChange={v => setAlias(u.key, v)}>
                    <SelectTrigger className="h-9 w-44" aria-label={`Match ${u.label} to`}><SelectValue placeholder="Same person as…" /></SelectTrigger>
                    <SelectContent>
                      {people.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                      <SelectItem value={IGNORE}>Ignore these votes</SelectItem>
                    </SelectContent>
                  </Select>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 3. People */}
        <section className="surface space-y-4 p-5">
          <div>
            <h2 className="section-title">Who's in the running</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Everyone on a team is in. Add anyone else who's voting or can win, like a friend who isn't on a team. Add a photo to use it instead of the avatar.
            </p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {people.map(p => (
              <PersonRow
                key={p.id}
                person={p}
                onPhoto={f => uploadPhoto(p, f)}
                onClearPhoto={() => clearPhoto(p.id)}
                onEditAvatar={p.guest ? () => setEditing(p) : undefined}
                onRemove={p.guest ? () => removeGuest(p.id) : undefined}
              />
            ))}
          </ul>
          <div className="space-y-1.5">
            <span className="label">In the show, use</span>
            <Select value={settings.pictures ?? 'photos'} onValueChange={v => patch({ pictures: v as DawgSettings['pictures'] })}>
              <SelectTrigger className="w-full sm:w-96"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="photos">Photos (avatar for anyone without one)</SelectItem>
                <SelectItem value="avatars">Avatars only</SelectItem>
                <SelectItem value="both">Both: avatar posing with their photo</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Press P during the show to switch.</p>
          </div>
          <form
            className="flex gap-2"
            onSubmit={e => {
              e.preventDefault();
              const key = normaliseName(newGuest);
              addGuest(newGuest, key && result.unresolved.some(u => u.key === key) ? key : undefined);
            }}
          >
            <Input value={newGuest} onChange={e => setNewGuest(e.target.value)} placeholder="Name of someone not on a team" aria-label="New person's name" />
            <Button type="submit" variant="outline" disabled={!newGuest.trim()} className="shrink-0">
              <Plus className="h-4 w-4" /> Add person
            </Button>
          </form>
        </section>

        {/* 4. Categories and scoring */}
        <section className="surface space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Categories and scoring</h2>
              <p className="mt-1 text-sm text-muted-foreground">Each question in the form is a category. The most points overall wins Dawg of the Year.</p>
            </div>
            {responses && (
              <label className="flex items-center gap-2 text-sm font-medium">
                <Switch checked={peek} onCheckedChange={setPeek} /> Show leaders
              </label>
            )}
          </div>

          <div className="space-y-2">
            <span className="label">How points work</span>
            <Select value={settings.scoring ?? 'votes'} onValueChange={v => patch({ scoring: v as DawgSettings['scoring'] })}>
              <SelectTrigger className="w-full sm:w-96"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="votes">Every vote is a point</SelectItem>
                <SelectItem value="podium">Top three in each category get 5, 3 and 1</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {!responses ? (
            <p className="text-sm text-muted-foreground">Generate from the sheet to see the categories.</p>
          ) : (
            <ol className="space-y-2">
              {result.allCategories.map((c, k) => (
                <li key={c.header} className="score-row flex flex-wrap items-center gap-3 p-3" data-off={!c.include || undefined}>
                  <div className="flex flex-col">
                    <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30" onClick={() => moveCategory(c.header, -1)} disabled={k === 0} aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30" onClick={() => moveCategory(c.header, 1)} disabled={k === result.allCategories.length - 1} aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                  </div>
                  <div className="min-w-[12rem] flex-1 space-y-1">
                    <Input
                      value={settings.categories?.[c.header]?.title ?? c.title}
                      onChange={e => setCategory(c.header, { title: e.target.value })}
                      aria-label="Category name"
                      className="h-9 font-semibold"
                    />
                    <p className="text-xs text-muted-foreground">
                      {c.totalVotes} {c.totalVotes === 1 ? 'vote' : 'votes'}
                      {showPreview && c.winners.length > 0 && <>, leading: {c.winners.map(w => w.name).join(' and ')}</>}
                    </p>
                  </div>
                  <Select value={String(weightOf(settings.categories?.[c.header]))} onValueChange={v => setCategory(c.header, { weight: Number(v) })}>
                    <SelectTrigger className="h-9 w-40" aria-label="How this category counts"><SelectValue /></SelectTrigger>
                    <SelectContent>{WEIGHTS.map(w => <SelectItem key={w.value} value={w.value}>{w.label}</SelectItem>)}</SelectContent>
                  </Select>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <Switch checked={c.include} onCheckedChange={v => setCategory(c.header, { include: v })} /> In show
                  </label>
                </li>
              ))}
            </ol>
          )}
          {result.skippedColumns.length > 0 && (
            <p className="text-xs text-muted-foreground">Left out as written answers: {result.skippedColumns.join(', ')}</p>
          )}

          {showPreview && result.standings.length > 0 && (
            <div className="space-y-2">
              <span className="label">Standings</span>
              <ol className="space-y-1.5">
                {result.standings.map(s => (
                  <li key={s.person.id} className="score-row flex items-center gap-3 px-3 py-2" data-leader={s.rank === 1 || undefined}>
                    <span className="w-6 font-semibold tabular">{s.rank}</span>
                    <PersonFace person={s.person} size={28} />
                    <span className="flex-1 font-semibold">{s.person.name}</span>
                    <span className="chip">{s.wins} won</span>
                    <span className="font-semibold tabular">{s.points}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {/* 5. Show title and opening slides */}
        <section className="surface space-y-4 p-5">
          <div>
            <h2 className="section-title">Opening slides</h2>
            <p className="mt-1 text-sm text-muted-foreground">Shown after the title, before the first category. One line per point.</p>
          </div>
          <div className="space-y-1.5">
            <span className="label">Show title</span>
            <Input value={settings.title ?? ''} onChange={e => patch({ title: e.target.value })} placeholder={title} aria-label="Show title" />
          </div>
          {slides.map((s, k) => (
            <div key={s.id} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex gap-2">
                <Input value={s.title} onChange={e => setSlides(slides.map(x => (x.id === s.id ? { ...x, title: e.target.value } : x)))} placeholder={`Slide ${k + 1} title`} aria-label="Slide title" />
                <Button variant="outline" size="icon" onClick={() => setSlides(slides.filter(x => x.id !== s.id))} aria-label="Remove slide"><Trash2 className="h-4 w-4" /></Button>
              </div>
              <Textarea value={s.body} onChange={e => setSlides(slides.map(x => (x.id === s.id ? { ...x, body: e.target.value } : x)))} rows={3} placeholder="What the slide says" aria-label="Slide text" />
            </div>
          ))}
          <Button variant="outline" onClick={() => setSlides([...slides, { id: newId(), title: '', body: '' }])}>
            <Plus className="h-4 w-4" /> Add slide
          </Button>
        </section>
      </div>

      <Dialog open={!!editing} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.name}'s avatar</DialogTitle>
            <DialogDescription>Make one by hand or from a selfie.</DialogDescription>
          </DialogHeader>
          {editing && (
            <AvatarEditor
              initial={parseTraits(editing.avatar)}
              seed={editing.id}
              name={editing.name}
              onSave={t => {
                saveGuestAvatar(editing.id, t);
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PersonFace({ person, size }: { person: DawgPerson; size: number }) {
  if (person.photo) return <img src={person.photo} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  return <Avatar traits={person.avatar} name={person.name} colorKey={person.teamId ?? person.id} size={size} decorative />;
}

function PersonRow({ person, onPhoto, onClearPhoto, onEditAvatar, onRemove }: {
  person: DawgPerson;
  onPhoto: (f: File) => void;
  onClearPhoto: () => void;
  onEditAvatar?: () => void;
  onRemove?: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <li className="score-row flex items-center gap-3 p-2.5">
      <button type="button" onClick={onEditAvatar} disabled={!onEditAvatar} className="shrink-0 rounded-full" aria-label={onEditAvatar ? `Edit ${person.name}'s avatar` : undefined}>
        <PersonFace person={person} size={44} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{person.name}</p>
        <p className="truncate text-xs text-muted-foreground">{person.guest ? 'Not on a team' : person.teamName}</p>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          await onPhoto(f);
          setBusy(false);
        }}
      />
      {person.photo ? (
        <Button variant="ghost" size="icon" onClick={onClearPhoto} aria-label={`Remove ${person.name}'s photo`} title="Use the avatar instead"><ImageOff className="h-4 w-4" /></Button>
      ) : (
        <Button variant="ghost" size="icon" onClick={() => fileRef.current?.click()} disabled={busy} aria-label={`Add a photo of ${person.name}`} title="Add a photo">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        </Button>
      )}
      {onRemove && (
        <Button variant="ghost" size="icon" onClick={onRemove} aria-label={`Remove ${person.name}`}><Trash2 className="h-4 w-4" /></Button>
      )}
    </li>
  );
}
