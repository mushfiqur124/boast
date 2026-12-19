// Every cutscene, played by a competition's own people: /cutscenes/:code
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { RecapPlayer } from '@/components/recap/RecapPlayer';
import { FinalBattlePlayer } from '@/components/recap/FinalBattlePlayer';
import { cannedCaption } from '@/components/recap/captions';
import { SCENE_IDS, type SceneId } from '@/components/recap/captionFacts';
import { showcaseScript, type BattleTeam } from '@/components/recap/finalBattle';

const LABELS: Record<SceneId, string> = {
  battle: 'Final battle: anime duels, then the war (Dawg Olympics ending)',
  brawl: 'Bar brawl',
  slap: 'Slap fight',
  armwrestle: 'Arm wrestle',
  chug: 'Chug-off',
  race: 'Race',
  plank: 'Plank-off',
  trivia: 'Trivia buzzer',
  teamwin: 'Team win',
  doubleko: 'Double K.O. (tie)',
};
const ORDER: SceneId[] = ['battle', ...SCENE_IDS.filter(s => s !== 'battle')];

export default function Cutscenes() {
  const { code = '' } = useParams();
  const [name, setName] = useState('');
  const [teams, setTeams] = useState<BattleTeam[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<SceneId | null>(null);

  useEffect(() => {
    void (async () => {
      const { data: comp } = await supabase.from('competitions').select('id, name').eq('code', code.toUpperCase()).maybeSingle();
      if (!comp) return setError('No competition with that code.');
      setName(comp.name);
      const { data } = await supabase.from('teams').select('id, name, total_score, participants (id, name, avatar)').eq('competition_id', comp.id);
      const list = (data ?? []).map(t => ({ ...t, total_score: t.total_score ?? 0, participants: t.participants ?? [] }));
      if (list.filter(t => t.participants.length).length < 2) return setError('Cutscenes need two teams with people on them.');
      setTeams(list.filter(t => t.participants.length));
    })();
  }, [code]);

  const script = playing && teams ? showcaseScript(teams, playing, name) : null;

  return (
    <div className="min-h-screen page-bg px-4 py-10">
      <div className="surface mx-auto max-w-xl space-y-4 p-5">
        <Link to={`/competition/${code}`} className="inline-flex items-center gap-1 text-sm font-semibold"><ArrowLeft className="h-4 w-4" /> {name || code}</Link>
        <h1 className="section-title text-2xl">Cutscenes</h1>
        <p className="text-sm text-muted-foreground">Every scene, starring this competition's teams: the top team beats the next one. Tap to skip, Esc to close.</p>
        {error && <p className="text-sm font-semibold text-destructive">{error}</p>}
        {!teams && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
        {teams && (
          <ul className="grid gap-2">
            {ORDER.map(s => (
              <li key={s}>
                <button type="button" onClick={() => setPlaying(s)} className="score-row flex w-full items-center gap-3 p-3 text-left font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[hsl(var(--ring))]">
                  <Play className="h-4 w-4 shrink-0" aria-hidden /> {LABELS[s]}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {script && playing === 'battle' && <FinalBattlePlayer script={script} onClose={() => setPlaying(null)} />}
      {script && playing !== 'battle' && <RecapPlayer key={playing} script={script} caption={cannedCaption(script, 1)} onClose={() => setPlaying(null)} />}
    </div>
  );
}
