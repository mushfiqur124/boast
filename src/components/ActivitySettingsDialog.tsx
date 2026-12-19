import { useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { AnswerShape } from '@/components/trivia/AnswerShape';

const TONES = ['red', 'blue', 'yellow', 'green'] as const;
const SHAPE_INK = [
  'text-[hsl(var(--k-red))]',
  'text-[hsl(var(--k-blue))]',
  'text-[hsl(var(--k-yellow))]',
  'text-[hsl(var(--k-green))]',
];

export interface EditableActivity {
  id: string;
  name: string;
  type: string;
  unit?: string | null;
  format?: string | null;
  completed: boolean;
  individual_bonuses?: boolean | null;
}

// Every way an activity can be scored, as one choice.
const KINDS = [
  { key: 'individual:score', type: 'individual', format: 'score', title: 'Score', hint: 'Everyone enters a number (reps, seconds). Team total adds them up.' },
  { key: 'individual:matches', type: 'individual', format: 'matches', title: 'Head-to-head', hint: 'Singles or doubles matches. Team with the most match wins takes it.' },
  { key: 'individual:rounds', type: 'individual', format: 'rounds', title: 'Rounds won', hint: 'Tally how many rounds each player wins (e.g. Wikipedia race).' },
  { key: 'individual:placement', type: 'individual', format: 'placement', title: 'Placement', hint: 'Finishing places, 1st is best.' },
  { key: 'team:score', type: 'team', format: 'score', title: 'Team win / lose', hint: 'Pick the winning team, or play a best-of series.' },
  { key: 'team:trivia', type: 'team', format: 'trivia', title: 'Trivia', hint: 'Hosted in the app, live on phones.' },
] as const;

export default function ActivitySettingsDialog({
  activity, onClose, onSaved,
}: { activity: EditableActivity; onClose: () => void; onSaved: () => void }) {
  // onSaved reloads the activities, which also recalculates every team total.
  const startKey = `${activity.type}:${activity.type === 'team' ? (activity.format === 'trivia' ? 'trivia' : 'score') : activity.format || 'score'}`;
  const [name, setName] = useState(activity.name);
  const [kind, setKind] = useState<string>(startKey);
  const [unit, setUnit] = useState(activity.unit ?? '');
  const [bonuses, setBonuses] = useState(activity.individual_bonuses ?? true);
  const [saving, setSaving] = useState(false);
  const chosen = KINDS.find(k => k.key === kind) ?? KINDS[0];
  const scoringChanged = kind !== startKey;
  const clearsResults = scoringChanged && activity.completed;

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (scoringChanged) {
        // Old results can’t be read under a new format: clear them (and any lineup) first.
        const { error: e1 } = await supabase.from('scores').delete().eq('activity_id', activity.id);
        if (e1) throw e1;
        const { error: e2 } = await supabase.from('matches').delete().eq('activity_id', activity.id);
        if (e2) throw e2;
      }
      const { error } = await supabase.from('activities').update({
        name: name.trim(),
        type: chosen.type,
        format: chosen.format,
        unit: chosen.format === 'score' && chosen.type === 'individual' ? unit.trim() || null : null,
        individual_bonuses: bonuses,
        ...(scoringChanged ? { completed: false, winner: null, lineup: null } : {}),
      }).eq('id', activity.id);
      if (error) throw error;
      toast({ title: 'Activity updated', description: clearsResults ? 'Its old results were cleared. Enter them again.' : undefined });
      onSaved();
      onClose();
    } catch (err) {
      console.error('Error updating activity:', err);
      toast({ title: "Couldn’t update the activity", variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Activity settings</DialogTitle>
          <DialogDescription>Rename it or change how it’s scored.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="activity-name">Name</Label>
            <Input id="activity-name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="space-y-2" role="radiogroup" aria-label="Scoring">
            <Label>Scoring</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {KINDS.map((k, i) => {
                const on = k.key === kind;
                return (
                  <button
                    key={k.key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setKind(k.key)}
                    data-tone={on ? TONES[i % TONES.length] : undefined}
                    className={cn(
                      'items-start text-left',
                      on
                        ? 'answer-btn'
                        : 'flex gap-3 rounded-xl border-2 border-border bg-card p-3 text-foreground shadow-[0_3px_0_hsl(var(--border))] transition-[transform,box-shadow,border-color] hover:border-primary/60 active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    )}
                  >
                    <AnswerShape index={i % 4} className={cn('mt-0.5 h-5 w-5', on ? 'fill-current' : cn('fill-current', SHAPE_INK[i % 4]))} />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 text-base font-bold">
                        {k.title}
                        <span className={on ? 'rounded-full bg-[hsl(var(--paper))] px-2 py-0.5 text-xs font-bold text-[hsl(var(--surface-ink))]' : 'chip text-xs'}>
                          {k.type === 'team' ? 'Team' : 'Players'}
                        </span>
                      </span>
                      <span className={cn('mt-1 block text-sm font-medium', on ? 'opacity-90' : 'text-muted-foreground')}>{k.hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          {chosen.type === 'individual' && chosen.format === 'score' && (
            <div className="space-y-1.5">
              <Label htmlFor="activity-unit-edit">Unit</Label>
              <Input id="activity-unit-edit" value={unit} onChange={e => setUnit(e.target.value)} placeholder="e.g. reps, seconds" />
            </div>
          )}
          {chosen.type === 'individual' && (
            <div className="flex items-start justify-between gap-3 rounded-lg border-2 border-border px-3 py-2.5">
              <Label htmlFor="activity-bonuses" className="text-sm font-normal text-muted-foreground">
                <span className="block font-bold text-foreground">Player bonuses</span>
                Extra points for the best and worst players, on top of the team result. Turn off for “team with the most wins”.
              </Label>
              <Switch id="activity-bonuses" checked={bonuses} onCheckedChange={setBonuses} />
            </div>
          )}
          {clearsResults && (
            <p className="flex items-start gap-2 rounded-lg bg-destructive px-3 py-2.5 text-sm font-semibold text-destructive-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Changing the scoring clears this activity’s saved results and team points. You’ll enter them again.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving || !name.trim()} variant={clearsResults ? 'destructive' : 'default'}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {clearsResults ? 'Clear results and save' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
