import { useState, useEffect, useRef, useMemo } from 'react';
import { sfx } from '@/lib/sound';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy, Crown, Medal, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnswerShape } from "@/components/trivia/AnswerShape";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { fireConfetti } from '@/components/trivia/podiumFx';
import { ordinal } from '@/lib/activityFormat';
import Roast from '@/components/Roast';
import { Avatar } from '@/components/avatar/Avatar';
import { registerTeamColors, teamColor } from '@/components/avatar/traits';
import { ChampionStage, RunnersUp, type RunnerUpTeam } from '@/components/celebration/CelebrationStage';
import { MvpSpotlight } from '@/components/celebration/MvpSpotlight';
import { planCelebration, prefersReducedMotion } from '@/components/celebration/plan';
import '@/celebration.css';
import { FinalBattlePlayer } from '@/components/recap/FinalBattlePlayer';
import { finalBattleScript } from '@/components/recap/finalBattle';
import { Swords } from 'lucide-react';
import type { Json } from '@/integrations/supabase/types';
import { matchRecords } from '@/lib/playerStats';

interface Team {
  id: string;
  name: string;
  captain: string;
  total_score: number;
  participants: Array<{
    id: string;
    name: string;
    avatar?: Json | null;
  }>;
}

interface Activity {
  id: string;
  name: string;
  type: string;
  unit: string | null;
  format?: string;
  winner: string | null;
  completed: boolean;
}

interface ActivityWinner {
  activity: Activity;
  winnerTeam?: Team;
  scores: Array<{
    team_id: string | null;
    participant_id: string | null;
    participant_name?: string;
    team_name?: string;
    score: number;
    points_earned: number;
  }>;
}

interface IndividualResult {
  participant_id: string;
  participant_name: string;
  team_name: string;
  team_id: string;
  score: number;
  label: string;
  rank: number;
}

interface MVPResult {
  participant_id: string;
  participant_name: string;
  team_name: string;
  team_id: string;
  average_rank: number;
  activity_ranks: Array<{
    activity_name: string;
    rank: number;
    score: number;
  }>;
}

const CompetitionResults = ({ competitionCode, competitionId }: { competitionCode: string, competitionId: string }) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activityWinners, setActivityWinners] = useState<ActivityWinner[]>([]);
  const [individualResults, setIndividualResults] = useState<Record<string, IndividualResult[]>>({});
  const [mvpResult, setMvpResult] = useState<MVPResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWinner, setShowWinner] = useState(false);
  const [drumRolling, setDrumRolling] = useState(true);
  const [count, setCount] = useState(3);
  const [runId, setRunId] = useState(0);
  // The final battle plays after the countdown and before the champion; once per visit.
  const [battleDue, setBattleDue] = useState(false);
  const [battleOpen, setBattleOpen] = useState(false);
  const mvpRef = useRef<HTMLElement>(null);

  useEffect(() => {
    loadResultsData();
  }, [competitionId]);

  useEffect(() => {
    // 3, 2, 1, then the winner floods the screen
    sfx('tickUrgent');
    const ticks = [setTimeout(() => { setCount(2); sfx('tickUrgent'); }, 1000), setTimeout(() => { setCount(1); sfx('tickUrgent'); }, 2000)];
    const drumrollTimer = setTimeout(() => {
      setDrumRolling(false);
      setBattleDue(true);
    }, 3000);

    return () => { clearTimeout(drumrollTimer); ticks.forEach(clearTimeout); };
  }, []);

  const loadResultsData = async () => {
    try {
      // Load teams with participants
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select(`
          *,
          participants (*)
        `)
        .eq('competition_id', competitionId)
        .order('total_score', { ascending: false });

      if (teamsError) throw teamsError;

      const formattedTeams = teamsData.map(team => ({
        id: team.id,
        name: team.name,
        captain: team.captain,
        total_score: team.total_score,
        participants: team.participants || []
      }));

      registerTeamColors(formattedTeams.map(t => t.id));
      setTeams(formattedTeams);

      // Load activities
      const { data: activitiesData, error: activitiesError } = await supabase
        .from('activities')
        .select('*')
        .eq('competition_id', competitionId);

      if (activitiesError) throw activitiesError;
      setActivities(activitiesData || []);

      // Load all scores to determine winners
      await loadActivityWinners(activitiesData || [], formattedTeams);
      await loadIndividualResults(activitiesData || [], formattedTeams);

    } catch (error) {
      console.error('Error loading results data:', error);
      toast({
        title: "Error",
        description: "Failed to load competition results",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadActivityWinners = async (activities: Activity[], teams: Team[]) => {
    const winners: ActivityWinner[] = [];

    for (const activity of activities) {
      const { data: scoresData, error } = await supabase
        .from('scores')
        .select('*')
        .eq('activity_id', activity.id)
        .eq('score_type', 'team');

      if (error) continue;

      const scores = scoresData?.map(score => ({
        team_id: score.team_id,
        participant_id: score.participant_id,
        score: score.value || 0,
        points_earned: score.points_earned,
        team_name: teams.find(t => t.id === score.team_id)?.name || ''
      })) || [];

      // Winning team: the single highest points total. A level top (a tie) has no winner.
      const totals = new Map<string, number>();
      for (const s of scores) if (s.team_id) totals.set(s.team_id, (totals.get(s.team_id) ?? 0) + (s.points_earned ?? 0));
      const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]);
      const tied = ranked.length > 1 && ranked[0][1] === ranked[1][1];
      const winnerTeam = ranked.length && !tied ? teams.find(t => t.id === ranked[0][0]) : undefined;

      winners.push({
        activity,
        winnerTeam,
        scores
      });
    }

    setActivityWinners(winners);
  };

  const loadIndividualResults = async (activities: Activity[], teams: Team[]) => {
    const results: Record<string, IndividualResult[]> = {};

    for (const activity of activities.filter(a => a.type === 'individual')) {
      const { data: scoresData, error } = await supabase
        .from('scores')
        .select('*')
        .eq('activity_id', activity.id)
        .eq('score_type', 'individual');

      if (error) continue;

      // Match events: records vs the other team only, from the stored matches (games between
      // teammates are bragging rights, shown as a note).
      let record: ReturnType<typeof matchRecords> = null;
      if (activity.format === 'matches') {
        const { data: matchRows } = await supabase
          .from('matches')
          .select('activity_id, player1_id, player2_id, player1b_id, player2b_id, winner_id')
          .eq('activity_id', activity.id);
        const everyone = teams.flatMap(t => t.participants.map(p => ({ id: p.id, name: p.name, team_id: t.id })));
        record = matchRecords(activity.id, (scoresData ?? []).map(s => s.participant_id || ''), matchRows ?? [], everyone);
      }

      const participantScores = scoresData?.map(score => {
        if (record && score.participant_id) {
          const id = score.participant_id;
          const participant = teams.flatMap(t => t.participants).find(p => p.id === id);
          const team = teams.find(t => t.participants.some(p => p.id === id));
          const note = record.notes.get(id);
          return {
            participant_id: id,
            participant_name: participant?.name || '',
            team_name: team?.name || '',
            team_id: team?.id || '',
            score: record.cross.get(id) ?? 0,
            label: `${record.cross.get(id) ?? 0}W–${record.crossLoss.get(id) ?? 0}L${note ? ` · ${note.charAt(0).toLowerCase()}${note.slice(1)}` : ''}`,
            rank: 0,
          };
        }
        const participant = teams.flatMap(t => t.participants).find(p => p.id === score.participant_id);
        const team = teams.find(t => t.participants.some(p => p.id === score.participant_id));
        
        return {
          participant_id: score.participant_id || '',
          participant_name: participant?.name || '',
          team_name: team?.name || '',
          team_id: team?.id || '',
          score: score.individual_score || 0,
          // individual_score is higher-is-better; value holds the place (placement) or losses (matches)
          label: activity.format === 'placement'
            ? `${ordinal(score.value || 0)}`
            : activity.format === 'matches'
              ? `${score.individual_score || 0}W–${score.value || 0}L`
              : activity.format === 'rounds'
                ? `${score.individual_score || 0} ${(score.individual_score || 0) === 1 ? 'win' : 'wins'}`
                : `${score.individual_score || 0}`,
          rank: 0
        };
      }) || [];

      // Sort by score (descending) and assign proper tie-aware ranks using dense ranking (1, 1, 2, 3...)
      participantScores.sort((a, b) => b.score - a.score);
      
      let currentRank = 1;
      for (let i = 0; i < participantScores.length; i++) {
        const result = participantScores[i];
        
        // If this isn't the first participant and their score is different from the previous one,
        // increment rank by 1 (dense ranking)
        if (i > 0 && participantScores[i - 1].score !== result.score) {
          currentRank++;
        }
        
        result.rank = currentRank;
      }

      results[activity.id] = participantScores;
    }

    setIndividualResults(results);
    
    // Calculate MVP after loading individual results
    calculateMVP(results, activities);
  };

  const calculateMVP = (individualResults: Record<string, IndividualResult[]>, activities: Activity[]) => {
    // Get only individual activities that have results
    const individualActivities = activities.filter(a => a.type === 'individual' && individualResults[a.id]);
    
    if (individualActivities.length === 0) {
      setMvpResult(null);
      return;
    }

    // Create a map to track each participant's ranks across activities
    const participantRanks: Record<string, {
      participant_name: string;
      team_name: string;
      team_id: string;
      ranks: Array<{ activity_name: string; rank: number; score: number; }>;
    }> = {};

    // Collect ranks for each participant across all individual activities
    individualActivities.forEach(activity => {
      const results = individualResults[activity.id] || [];
      results.forEach(result => {
        if (!participantRanks[result.participant_id]) {
          participantRanks[result.participant_id] = {
            participant_name: result.participant_name,
            team_name: result.team_name,
            team_id: result.team_id,
            ranks: []
          };
        }
        participantRanks[result.participant_id].ranks.push({
          activity_name: activity.name,
          rank: result.rank,
          score: result.score
        });
      });
    });

    // Calculate MVP (participant with lowest average rank, but only if they participated in all activities)
    let mvp: MVPResult | null = null;
    let bestAverageRank = Infinity;

    Object.entries(participantRanks).forEach(([participantId, data]) => {
      // Only consider participants who participated in all individual activities
      if (data.ranks.length === individualActivities.length) {
        const averageRank = data.ranks.reduce((sum, r) => sum + r.rank, 0) / data.ranks.length;
        
        if (averageRank < bestAverageRank) {
          bestAverageRank = averageRank;
          mvp = {
            participant_id: participantId,
            participant_name: data.participant_name,
            team_name: data.team_name,
            team_id: data.team_id,
            average_rank: averageRank,
            activity_ranks: data.ranks
          };
        }
      }
    });

    setMvpResult(mvp);
  };

  const battleScript = useMemo(() => finalBattleScript(teams, 'Dawg Olympics'), [teams]);
  useEffect(() => {
    if (!battleDue || loading) return;
    setBattleDue(false);
    if (battleScript && !prefersReducedMotion()) setBattleOpen(true);
    else setShowWinner(true);
  }, [battleDue, loading, battleScript]);
  const closeBattle = () => {
    setBattleOpen(false);
    setShowWinner(true);
    setRunId(r => r + 1);
  };

  const winningTeam = teams[0];
  const winners = (winningTeam?.participants ?? []).slice(0, 10);
  const runnerUps: RunnerUpTeam[] = teams.slice(1, 4).map(t => ({
    id: t.id,
    name: t.name,
    rank: 1 + teams.filter(o => o.total_score > t.total_score).length,
    score: t.total_score,
    colour: teamColor(t.id),
    members: t.participants.slice(0, 8),
  }));
  const loserCount = runnerUps.reduce((n, t) => n + t.members.length, 0);
  const plan = planCelebration(winners.length, loserCount, !!mvpResult);
  const ready = showWinner && !loading && !!winningTeam;

  // Sound and confetti cues for the celebration, on the same clock as the CSS delays.
  useEffect(() => {
    if (!ready) return;
    fireConfetti(true);
    sfx('fanfare');
    if (prefersReducedMotion()) return;
    const at = (ms: number | null, fn: () => void) => (ms === null ? undefined : window.setTimeout(fn, ms));
    const timers = [
      ...plan.winners.map(ms => at(ms, () => sfx('pop'))),
      at(plan.captain, () => { sfx('pop'); sfx('cheer'); }),
      at(plan.crown, () => { sfx('sting'); fireConfetti(false); }),
      at(plan.losers[0] ?? null, () => sfx('crowd')),
      at(plan.drumroll, () => sfx('drumroll')),
      at(plan.mvp, () => {
        sfx('crash');
        sfx('correct', 0.05);
        mvpRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }),
    ];
    return () => timers.forEach(t => t !== undefined && clearTimeout(t));
    // The plan is derived from these counts; rerun only when the cast changes or on replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, runId, winners.length, loserCount, !!mvpResult]);

  const replay = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    setRunId(r => r + 1);
  };

  const podiumStyles: Record<number, { block: string; text: string; height: string }> = {
    1: { block: 'bg-gold/15 border-gold/30', text: 'text-gold', height: 'h-28' },
    2: { block: 'bg-silver/15 border-silver/30', text: 'text-silver', height: 'h-20' },
    3: { block: 'bg-bronze/15 border-bronze/30', text: 'text-bronze', height: 'h-14' },
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center page-bg">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full motion-reduce:animate-none border-2 border-border border-t-primary"></div>
          <p className="text-sm text-muted-foreground">Loading results…</p>
        </div>
      </div>
    );
  }

  const avatarOf = (participantId: string) =>
    teams.flatMap(t => t.participants).find(p => p.id === participantId)?.avatar ?? null;

  return (
    <div className="min-h-screen page-bg px-4 py-10 sm:px-6">
      {battleOpen && battleScript && <FinalBattlePlayer script={battleScript} onClose={closeBattle} />}
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Winner announcement: a countdown, then the champion on a solid slab */}
        <div className="py-6 sm:py-10">
          {drumRolling && (
            <div className="flex flex-col items-center gap-6 text-center" aria-live="polite">
              <div key={count} data-count={count} className="reveal-count animate-count-pop">
                <AnswerShape index={3 - count} className="reveal-count-shape" />
                <span className="reveal-count-num tabular">{count}</span>
              </div>
              <p className="text-xl font-semibold">And the winner is</p>
              <div className="drumroll-track" aria-hidden><div className="drumroll-fill" /></div>
            </div>
          )}

          {ready && (
            <div key={runId} className="space-y-6">
              <div className="champion-slab animate-slab-in">
                <div className="champion-shapes" aria-hidden>
                  {[0, 1, 2, 3].map(i => <AnswerShape key={i} index={i} className="champion-shape" />)}
                </div>
                <h1 className="champion-name break-words">{winningTeam.name}</h1>
                <ChampionStage
                  members={winners}
                  captain={winningTeam.captain}
                  colour={teamColor(winningTeam.id)}
                  delays={plan.winners}
                  captainDelay={plan.captain}
                  crownDelay={plan.crown}
                />
                <div className="champion-stats">
                  <div className="stat-tile" data-tone="yellow">
                    <span className="stat-tile-value tabular">{winningTeam.total_score}</span>
                    <span className="stat-tile-label">points</span>
                  </div>
                  <div className="stat-tile" data-tone="white">
                    <span className="stat-tile-value stat-tile-value--text">{winningTeam.captain}</span>
                    <span className="stat-tile-label">captain</span>
                  </div>
                </div>
                <RunnersUp teams={runnerUps} delays={plan.losers} />
              </div>

              {mvpResult && plan.mvp !== null && (
                <MvpSpotlight
                  ref={mvpRef}
                  name={mvpResult.participant_name}
                  teamName={mvpResult.team_name}
                  avatar={avatarOf(mvpResult.participant_id)}
                  colour={teamColor(mvpResult.team_id)}
                  averageRank={mvpResult.average_rank}
                  ranks={mvpResult.activity_ranks}
                  delay={plan.mvp}
                />
              )}

              <div className="cele-replay">
                <Button variant="outline" size="lg" onClick={replay}>
                  <RotateCcw className="h-4 w-4" aria-hidden /> Replay celebration
                </Button>
                {battleScript && (
                  <Button variant="outline" size="lg" onClick={() => setBattleOpen(true)}>
                    <Swords className="h-4 w-4" aria-hidden /> Watch the final battle
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        {showWinner && (
          <>
            {/* Team Standings */}
            <Card className="shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-xl font-semibold tracking-tight">Final standings</CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-0">
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {teams.map((team, index) => (
                    <div
                      key={team.id}
                      className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start ${
                        index === 0 ? 'bg-primary/5' : 'bg-card'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-4">
                        <span
                          className={`w-6 pt-0.5 font-mono text-lg font-semibold tabular ${
                            index === 0 ? 'text-primary' : 'text-muted-foreground'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-2">
                          <div>
                            <h3 className="flex items-center gap-2 text-base font-semibold tracking-tight">
                              {index === 0 ? (
                                <Trophy className="h-4 w-4 text-primary" />
                              ) : (
                                <Medal className="h-4 w-4 text-muted-foreground" />
                              )}
                              <span className="truncate">{team.name}</span>
                            </h3>
                            <p className="text-xs text-muted-foreground">Captain: {team.captain}</p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {team.participants.map(participant => (
                              <Badge
                                key={participant.id}
                                variant={participant.name === team.captain ? "default" : "secondary"}
                                className="gap-1 py-0.5 pl-0.5"
                              >
                                <Avatar traits={participant.avatar} name={participant.name} colorKey={team.id} size={20} decorative />
                                {participant.name === team.captain && <Crown className="h-3 w-3" />}
                                {participant.name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="pl-10 text-left sm:pl-0 sm:text-right">
                        <p
                          className={`text-3xl font-semibold tracking-tight tabular ${
                            index === 0 ? 'text-primary' : 'text-foreground'
                          }`}
                        >
                          {team.total_score}
                        </p>
                        <p className="label">points</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Activity Winners */}
            <Card className="shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-xl font-semibold tracking-tight">Activity winners</CardTitle>
              </CardHeader>
              <CardContent className="p-5 pt-0">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {activityWinners.map(({ activity, winnerTeam, scores }) => (
                    <div
                      key={activity.id}
                      className="rounded-lg border border-border bg-surface-2 px-3 py-2.5"
                    >
                      <p className="truncate text-xs text-muted-foreground">{activity.name}</p>
                      {winnerTeam ? (
                        <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-primary" />
                          <span className="truncate">{winnerTeam.name}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-sm text-muted-foreground">{scores.length > 1 ? 'Tie' : 'No winner recorded'}</p>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Individual Podiums */}
            {Object.keys(individualResults).length > 0 && (
              <Card className="shadow-none">
                <CardHeader className="p-5 pb-3">
                  <CardTitle className="text-xl font-semibold tracking-tight">Individual champions</CardTitle>
                </CardHeader>
                <CardContent className="p-5 pt-0">
                  <div className="divide-y divide-border">
                    {Object.entries(individualResults).map(([activityId, results]) => {
                      const activity = activities.find(a => a.id === activityId);
                      if (!activity || results.length === 0) return null;

                      return (
                        <div key={activityId} className="space-y-4 py-6 first:pt-2 last:pb-0">
                          <h3 className="text-center text-base font-semibold tracking-tight">{activity.name}</h3>
                          <div className="flex flex-wrap items-end justify-center gap-2">
                            {/* Group participants by rank for proper tie display */}
                            {[1, 2, 3].map(rank => {
                              const playersAtRank = results.filter(r => r.rank === rank);
                              if (playersAtRank.length === 0) return null;
                              const style = podiumStyles[rank];

                              return playersAtRank.map((result) => (
                                <div key={result.participant_id} className="mb-2 w-28 text-center">
                                  <div className="mb-2 flex flex-col items-center space-y-0.5 px-1">
                                    <Avatar traits={avatarOf(result.participant_id)} name={result.participant_name} colorKey={result.team_id} size={rank === 1 ? 'lg' : 'md'} expression={rank === 1 ? 'happy' : undefined} className="mb-1" decorative />
                                    <p className="truncate text-sm font-semibold" title={result.participant_name}>
                                      {result.participant_name}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground" title={result.team_name}>
                                      {result.team_name}
                                    </p>
                                    <p className={`font-mono text-sm font-semibold tabular ${style.text}`}>
                                      {result.label}
                                    </p>
                                  </div>
                                  <div
                                    className={`flex w-28 items-start justify-center rounded-t-lg border border-b-0 pt-2 ${style.block} ${style.height}`}
                                  >
                                    <span
                                      className={`font-mono font-semibold tabular ${style.text} ${
                                        rank === 1 ? 'text-3xl' : rank === 2 ? 'text-2xl' : 'text-xl'
                                      }`}
                                    >
                                      {rank}
                                    </span>
                                  </div>
                                </div>
                              ));
                            })}
                          </div>

                          {/* Additional participants */}
                          {results.filter(r => r.rank > 3).length > 0 && (
                            <div className="space-y-2">
                              <p className="label">All participants</p>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {results.filter(r => r.rank > 3).map(result => (
                                  <div
                                    key={result.participant_id}
                                    className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2.5"
                                  >
                                    <div className="flex min-w-0 items-center gap-3">
                                      <span className="w-5 font-mono text-xs tabular text-muted-foreground">
                                        {result.rank}
                                      </span>
                                      <Avatar traits={avatarOf(result.participant_id)} name={result.participant_name} colorKey={result.team_id} size="sm" decorative />
                                      <div className="min-w-0">
                                        <p className="truncate text-sm font-medium">{result.participant_name}</p>
                                        <p className="truncate text-xs text-muted-foreground">{result.team_name}</p>
                                      </div>
                                    </div>
                                    <span className="font-mono text-sm font-semibold tabular">{result.label}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* AI roast */}
            <section className="border-t border-border pt-10">
              <Roast competitionId={competitionId} readOnly />
            </section>
          </>
        )}
      </div>
    </div>
  );
};

export default CompetitionResults;
