// Mobile-first avatar editor: live full-body preview, per-trait option rows (swipeable chips,
// swatches and mini previews), randomise, optional selfie start. The caller saves via onSave.
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, Loader2, Minus, Plus, Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AvatarRig } from './AvatarRig';
import { SelfieCapture } from './SelfieCapture';
import { EXPRESSIONS, type Crop, type Expression } from './rigSpec';
import {
  TRAIT_OPTIONS, normalizeTraits, optionLabel, randomTraits, type AvatarTraits, type Choice, type EnumTraitKey, type Swatch,
} from './traits';

type Category =
  | { key: EnumTraitKey; label: string; kind: 'swatch' }
  | { key: EnumTraitKey; label: string; kind: 'shape'; crop: Crop }
  | { key: 'number'; label: string; kind: 'number' };

/** Headwear that covers the crown, so hair mostly disappears under it (matches the rig). */
const HAIR_HIDING_HATS = new Set<string>(['cap', 'cap_back', 'beanie', 'bucket', 'bandana']);

const CATEGORIES: Category[] = [
  { key: 'skin', label: 'Skin', kind: 'swatch' },
  { key: 'face', label: 'Face', kind: 'shape', crop: 'head' },
  { key: 'hair', label: 'Hair', kind: 'shape', crop: 'head' },
  { key: 'hairColor', label: 'Hair colour', kind: 'swatch' },
  { key: 'facialHair', label: 'Facial hair', kind: 'shape', crop: 'head' },
  { key: 'brows', label: 'Brows', kind: 'shape', crop: 'head' },
  { key: 'eyes', label: 'Eyes', kind: 'shape', crop: 'head' },
  { key: 'nose', label: 'Nose', kind: 'shape', crop: 'head' },
  { key: 'glasses', label: 'Glasses', kind: 'shape', crop: 'head' },
  { key: 'headwear', label: 'Hat', kind: 'shape', crop: 'bust' },
  { key: 'top', label: 'Top', kind: 'shape', crop: 'full' },
  { key: 'topColor', label: 'Top colour', kind: 'swatch' },
  { key: 'accentColor', label: 'Accent', kind: 'swatch' },
  { key: 'number', label: 'Number', kind: 'number' },
  { key: 'bottom', label: 'Bottoms', kind: 'shape', crop: 'full' },
  { key: 'bottomColor', label: 'Bottoms colour', kind: 'swatch' },
  { key: 'shoeColor', label: 'Shoes', kind: 'swatch' },
  { key: 'accessory', label: 'Extras', kind: 'shape', crop: 'full' },
  { key: 'build', label: 'Build', kind: 'shape', crop: 'full' },
];

/** Which expression a mini preview uses, so the feature in question is visible. */
const PREVIEW_EXPRESSION: Partial<Record<EnumTraitKey, Expression>> = { eyes: 'neutral', brows: 'neutral' };

export interface AvatarEditorProps {
  /** Starting look; null starts from a random one (seeded by `seed` when given). */
  initial?: AvatarTraits | null;
  seed?: string;
  /** Called with the final traits. May return a promise; the Save button spins until it settles. */
  onSave: (traits: AvatarTraits) => void | Promise<void>;
  onCancel?: () => void;
  /** Show the "From a selfie" entry (default true). */
  enableSelfie?: boolean;
  /** Open straight into the selfie step. */
  startWithSelfie?: boolean;
  saveLabel?: string;
  /** Shown under the preview, e.g. the player's name. */
  name?: string;
  className?: string;
}

export function AvatarEditor({
  initial, seed, onSave, onCancel, enableSelfie = true, startWithSelfie = false, saveLabel = 'Save avatar', name, className,
}: AvatarEditorProps) {
  const [traits, setTraits] = useState<AvatarTraits>(() => (initial ? normalizeTraits(initial) ?? randomTraits(seed) : randomTraits(seed)));
  const [catIndex, setCatIndex] = useState(0);
  const [expression, setExpression] = useState<Expression>('happy');
  const [selfie, setSelfie] = useState(startWithSelfie && enableSelfie);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const cat = CATEGORIES[catIndex];

  const options = useMemo(() => (cat.kind === 'number' ? [] : (TRAIT_OPTIONS[cat.key] as readonly Choice[])), [cat]);
  const currentId = cat.kind === 'number' ? String(traits.number) : String(traits[cat.key]);

  // Hats that cover the crown hide most hairstyles. While picking hair, show it hat-off
  // (preview and thumbnails) so every option looks different, with a note and a quick fix.
  const hatHidesHair = (cat.key === 'hair' || cat.key === 'hairColor') && HAIR_HIDING_HATS.has(traits.headwear);
  const shown = hatHidesHair ? { ...traits, headwear: 'none' as AvatarTraits['headwear'] } : traits;

  const set = (patch: Partial<AvatarTraits>) => {
    setSaveError('');
    setTraits(t => ({ ...t, ...patch }));
  };

  const step = (dir: 1 | -1) => {
    if (cat.kind === 'number') {
      set({ number: (traits.number + dir + 100) % 100 });
      return;
    }
    const i = options.findIndex(o => o.id === currentId);
    const next = options[(i + dir + options.length) % options.length];
    set({ [cat.key]: next.id } as Partial<AvatarTraits>);
  };

  // Keep the selected option in view when it changes (arrows, swipes, randomise).
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rowRef.current?.querySelector<HTMLElement>('[data-selected="true"]');
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [currentId, catIndex]);
  const catRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    catRef.current?.querySelector<HTMLElement>('[data-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [catIndex]);

  // Swipe the preview to flip through the current trait; tap it to pull a face.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) setExpression(x => EXPRESSIONS[(EXPRESSIONS.indexOf(x) + 1) % (EXPRESSIONS.length - 1)]);
  };

  const save = async () => {
    setSaving(true);
    setSaveError('');
    try {
      await onSave(traits);
    } catch (e) {
      setSaveError((e as Error)?.message || "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (selfie) {
    return (
      <div className={cn('mx-auto w-full max-w-md rounded-2xl border bg-card p-4', className)}>
        <SelfieCapture
          onCancel={() => setSelfie(false)}
          onTraits={(next, source) => {
            // A selfie keeps the person's jersey number; random replaces everything.
            setTraits(source === 'selfie' ? { ...next, number: traits.number } : next);
            setExpression('happy');
            setSelfie(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className={cn('mx-auto flex w-full max-w-md flex-col gap-3 rounded-2xl border bg-card p-3 sm:p-4', className)}>
      {/* Preview */}
      <div className="relative flex items-center justify-center rounded-xl bg-secondary py-3">
        <Button variant="ghost" size="icon" className="absolute left-1 top-1/2 h-11 w-11 -translate-y-1/2" onClick={() => step(-1)} aria-label={`Previous ${cat.label.toLowerCase()}`}>
          <ChevronLeft className="!size-6" />
        </Button>
        <div
          className="cursor-pointer touch-pan-y select-none"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (swipe.current = null)}
          title="Swipe to change, tap to pull a face"
        >
          {/* Big preview: most of the box height on phones, capped on tall screens. */}
          <div style={{ height: 'clamp(250px, 44vh, 380px)', aspectRatio: '200 / 360' }}>
            <AvatarRig traits={shown} expression={expression} title={name ? `${name}'s avatar` : 'Avatar preview'} style={{ width: '100%', height: '100%' }} />
          </div>
        </div>
        <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 h-11 w-11 -translate-y-1/2" onClick={() => step(1)} aria-label={`Next ${cat.label.toLowerCase()}`}>
          <ChevronRight className="!size-6" />
        </Button>
      </div>

      <div className="flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <div className="label">{cat.label}</div>
          <div className="truncate text-base font-bold">{cat.kind === 'number' ? `#${traits.number}` : optionLabel(cat.key, currentId)}</div>
        </div>
        <div className="flex shrink-0 gap-2">
          {enableSelfie && (
            <Button variant="secondary" size="sm" onClick={() => setSelfie(true)}>
              <Camera /> Selfie
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => set(randomTraits())}>
            <Shuffle /> Random
          </Button>
        </div>
      </div>

      {hatHidesHair && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground">
          <span className="min-w-0">Showing it hat-off. Your {optionLabel('headwear', traits.headwear).toLowerCase()} covers most of your hair.</span>
          <Button variant="outline" size="sm" className="h-8 shrink-0" onClick={() => set({ headwear: 'none' })}>
            Remove hat
          </Button>
        </div>
      )}

      {/* Categories */}
      <div ref={catRef} className="-mx-3 flex snap-x gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:-mx-4 sm:px-4" role="group" aria-label="Avatar features">
        {CATEGORIES.map((c, i) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={i === catIndex}
            data-selected={i === catIndex}
            onClick={() => setCatIndex(i)}
            className={cn(
              'shrink-0 snap-start rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              i === catIndex ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-accent',
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Options */}
      <div ref={rowRef} className="-mx-3 flex min-h-[92px] snap-x snap-mandatory items-center gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none] sm:-mx-4 sm:px-4">
        {cat.kind === 'number' && (
          <div className="flex w-full items-center justify-center gap-3">
            <Button variant="secondary" size="icon" onClick={() => step(-1)} aria-label="Lower number">
              <Minus />
            </Button>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={99}
              value={traits.number}
              onChange={e => {
                const n = Math.round(Number(e.target.value));
                if (Number.isFinite(n)) set({ number: Math.max(0, Math.min(99, n)) });
              }}
              className="h-12 w-20 rounded-lg border border-input bg-background text-center text-2xl font-bold tabular"
              aria-label="Jersey number"
            />
            <Button variant="secondary" size="icon" onClick={() => step(1)} aria-label="Higher number">
              <Plus />
            </Button>
          </div>
        )}
        {cat.kind === 'swatch' &&
          (options as readonly Swatch[]).map(o => {
            const selected = o.id === currentId;
            return (
              <button
                key={o.id}
                type="button"
                data-selected={selected}
                onClick={() => set({ [cat.key]: o.id } as Partial<AvatarTraits>)}
                aria-label={o.label}
                aria-pressed={selected}
                title={o.label}
                className={cn(
                  'relative h-12 w-12 shrink-0 snap-center rounded-full border-2 border-border transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  selected && 'scale-110 border-foreground',
                )}
                style={{ background: o.hex }}
              >
                {selected && (
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        {cat.kind === 'shape' &&
          options.map(o => {
            const selected = o.id === currentId;
            const preview = { ...shown, [cat.key]: o.id } as AvatarTraits;
            const tall = cat.crop === 'full';
            return (
              <button
                key={o.id}
                type="button"
                data-selected={selected}
                onClick={() => set({ [cat.key]: o.id } as Partial<AvatarTraits>)}
                aria-pressed={selected}
                className={cn(
                  'flex w-[76px] shrink-0 snap-center flex-col items-center gap-1 rounded-xl border-2 bg-background p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  selected ? 'border-primary' : 'border-border hover:border-input',
                )}
              >
                <AvatarRig traits={preview} crop={cat.crop} size={tall ? 96 : 64} expression={PREVIEW_EXPRESSION[cat.key] ?? 'neutral'} />
                <span className={cn('w-full truncate text-center text-[11px] leading-tight', selected ? 'font-bold text-foreground' : 'text-muted-foreground')}>{o.label}</span>
              </button>
            );
          })}
      </div>

      {saveError && <p className="px-1 text-sm font-semibold text-destructive">{saveError}</p>}
      <div className="flex gap-2">
        {onCancel && (
          <Button variant="secondary" className="flex-1" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button className="flex-[2]" size="lg" onClick={() => void save()} disabled={saving}>
          {saving ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Check />} {saveLabel}
        </Button>
      </div>
    </div>
  );
}

export default AvatarEditor;
