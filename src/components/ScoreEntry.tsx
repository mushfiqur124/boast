import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trophy, Trash2, Swords, Crown, Loader2, Play, ListChecks, Minus, Plus } from "lucide-react";
import { ordinal, placementPoints } from "@/lib/activityFormat";
import { hasSavedTriviaGame } from "./trivia/storageKeys";
import { useRecapHost } from "./recap/RecapHost";
import { Avatar } from "./avatar/Avatar";
import { registerTeamColors } from "./avatar/traits";
import type { Json } from "@/integrations/supabase/types";
import { saveActivityResults, tiePoints, winLossTeamScores, type ScoreInsert, type ScoringRules } from "@/lib/teamScores";
import MatchLineup from "./MatchLineup";
import SeriesTracker from "./SeriesTracker";
import { SERIES_OPTIONS, parseSeries, seriesWinner, seriesWins, type Series } from "@/lib/series";
import { fromMatchRows, parseStoredLineup, tallyLineup, toMatchRows, type LineupMatch } from "@/lib/matchLineup";

// The trivia host view carries the whole question pool, so it loads on demand.
const TriviaGame = lazy(() => import('./trivia/TriviaGame'));

interface Activity {
  id: string;
  name: string;
  type: string;
  unit?: string;
  format?: string;
  completed: boolean;
}

interface Team {
  id: string;
  name: string;
  captain: string;
  total_score: number;
}

interface Participant {
  id: string;
  name: string;
  team_id: string;
  avatar?: Json | null;
}


interface TeamSummary {
  team_id: string;
  team_name: string;
  total_score: number;
  participants: { id: string; name: string; score: number }[];
  placement_bonus: number;
  individual_bonuses: { participant: string; bonus: number; reason: string }[];
  total_individual_bonuses: number;
  final_points: number;
}

const ScoreEntry = ({ 
  activity, 
  competitionId, 
  competitionCode,
  onClose, 
  onScoresUpdated 
}: { 
  activity: Activity;
  competitionId: string;
  competitionCode: string;
  onClose: () => void;
  onScoresUpdated: () => void;
}) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [teamScores, setTeamScores] = useState<Record<string, number>>({});
  const [individualScores, setIndividualScores] = useState<Record<string, number>>({});
  const [selectedWinnerTeam, setSelectedWinnerTeam] = useState<string>('');
  const [useCustomScores, setUseCustomScores] = useState(false);
  const [matches, setMatchesState] = useState<LineupMatch[]>([]);
  const [bonusesOn, setBonusesOn] = useState(true);
  const [series, setSeriesState] = useState<Series | null>(null);
  const seriesDirty = useRef(false);
  const lineupDirty = useRef(false);
  // Every lineup edit is saved to the activity, so the plan and results survive reloads and other devices.
  const setMatches = (next: LineupMatch[]) => { lineupDirty.current = true; setMatchesState(next); };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [playingTrivia, setPlayingTrivia] = useState(false);
  const recapHost = useRecapHost();
  const [scoringRules, setScoringRules] = useState<ScoringRules>({
    teamWin: 50,
    teamLoss: 0,
    firstPlace: 10,
    secondPlace: 5,
    lastPlace: -5
  });

  useEffect(() => {
    const initializeData = async () => {
      await loadScoringRules();
      await loadData();
    };
    initializeData();
    // Keyed on the activity id, not the object: a parent re-render (realtime refresh) that
    // hands over a fresh activity object must not reload and wipe unsaved entries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competitionId, activity.id, activity.format]);

  const loadScoringRules = async () => {
    try {
      const { data, error } = await supabase
        .from('scoring_rules')
        .select('*')
        .eq('competition_id', competitionId)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 means no rows found
        throw error;
      }

      if (data) {
        setScoringRules({
          teamWin: data.team_win_points,
          teamLoss: data.team_loss_points,
          firstPlace: data.first_place_bonus,
          secondPlace: data.second_place_bonus,
          lastPlace: data.last_place_penalty
        });
      }
    } catch (error) {
      console.error('Error loading scoring rules:', error);
      // Keep default values if loading fails
    }
  };

  const loadData = async () => {
    try {
      // Load teams
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('*')
        .eq('competition_id', competitionId);

      if (teamsError) throw teamsError;
      registerTeamColors((teamsData || []).map(t => t.id));
      setTeams(teamsData || []);

      // Load participants (including captains)
      const { data: participantsData, error: participantsError } = await supabase
        .from('participants')
        .select('*')
        .in('team_id', (teamsData || []).map(t => t.id));

      if (participantsError) throw participantsError;
      setParticipants(participantsData || []);

      // Load existing scores
      const { data: scoresData, error: scoresError } = await supabase
        .from('scores')
        .select('*')
        .eq('activity_id', activity.id);

      if (scoresError) throw scoresError;

      const existingTeamScores: Record<string, number> = {};
      const existingIndividualScores: Record<string, number> = {};
      let winnerTeam = '';
      
      scoresData?.forEach(score => {
        if (score.score_type === 'team' && score.team_id) {
          existingTeamScores[score.team_id] = score.value || 0;
          if (score.points_earned === scoringRules.teamWin) {
            winnerTeam = score.team_id;
          }
        } else if (score.score_type === 'individual' && score.participant_id) {
          // Placement activities keep the raw place in value; individual_score holds placement points
          existingIndividualScores[score.participant_id] = activity.format === 'placement'
            ? score.value || 0
            : score.individual_score || 0;
        }
      });
      
      setTeamScores(existingTeamScores);
      setIndividualScores(existingIndividualScores);
      setSelectedWinnerTeam(winnerTeam);
      setUseCustomScores(Object.keys(existingTeamScores).length > 0 && !winnerTeam);

      if (activity.type === 'team') {
        const { data: lineupRow } = await supabase.from('activities').select('lineup').eq('id', activity.id).single();
        setSeriesState(parseSeries(lineupRow?.lineup));
      }

      if (activity.type !== 'team') {
        const { data: bonusRow } = await supabase.from('activities').select('individual_bonuses').eq('id', activity.id).single();
        setBonusesOn(bonusRow?.individual_bonuses ?? true);
      }

      if (activity.format === 'matches') {
        const players = (participantsData || []).map(p => ({ id: p.id, name: p.name, team_id: p.team_id || '' }));
        const { data: actRow } = await supabase.from('activities').select('lineup').eq('id', activity.id).single();
        const stored = parseStoredLineup(actRow?.lineup, players);
        if (stored && stored.length) {
          setMatchesState(stored);
        } else {
          const { data: matchesData, error: matchesError } = await supabase
            .from('matches')
            .select('player1_id, player2_id, player1b_id, player2b_id, winner_id, stage')
            .eq('activity_id', activity.id)
            .order('created_at');
          if (matchesError) throw matchesError;
          setMatchesState(fromMatchRows(matchesData || []));
        }
      }

    } catch (error) {
      console.error('Error loading score entry data:', error);
      toast({
        title: "Error",
        description: "Failed to load score entry data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const updateTeamScore = (teamId: string, value: string) => {
    const numValue = parseFloat(value) || 0;
    setTeamScores(prev => ({ ...prev, [teamId]: numValue }));
  };

  const updateIndividualScore = (participantId: string, value: string) => {
    const numValue = parseFloat(value) || 0;
    setIndividualScores(prev => ({ ...prev, [participantId]: numValue }));
  };

  const format = activity.format || 'score';

  const lineupPlayers = participants.map(p => ({ id: p.id, name: p.name, team_id: p.team_id }));
  const lineupTally = () => tallyLineup(matches, lineupPlayers, teams.map(t => t.id));

  // Scores used for ranking and team totals, higher is better in every format:
  // score -> the number entered; placement -> placement points; matches -> wins.
  // For placement and matches only players who took part are included.
  const getEffectiveScores = (): Record<string, number> => {
    if (format === 'placement') {
      const placed = Object.entries(individualScores).filter(([, place]) => place > 0);
      return Object.fromEntries(placed.map(([id, place]) => [id, placementPoints(place, placed.length)]));
    }
    if (format === 'matches') return lineupTally().playerWins;
    return individualScores;
  };

  const getLosses = (participantId: string) => lineupTally().playerLosses[participantId] ?? 0;

  const scoreLabel = (participantId: string, score: number) => {
    if (format === 'placement') return `${ordinal(individualScores[participantId])} place`;
    if (format === 'matches') {
      const beat = lineupTally().teammateWins[participantId] ?? [];
      return `${score}W–${getLosses(participantId)}L${beat.length ? ` · beat ${beat.map(participantName).join(', ')} head-to-head` : ''}`;
    }
    if (format === 'rounds') return `${score} ${score === 1 ? 'win' : 'wins'}`;
    return `${score} ${activity.unit || ''}`.trim();
  };

  const totalLabel = format === 'placement' ? 'placement pts' : format === 'matches' || format === 'rounds' ? 'wins' : activity.unit || '';

  const participantName = (id: string) => participants.find(p => p.id === id)?.name || 'Unknown';
  const participantTeamName = (id: string) => {
    const teamId = participants.find(p => p.id === id)?.team_id;
    return teams.find(t => t.id === teamId)?.name || '';
  };

  const calculateTeamSummaries = (): TeamSummary[] => {
    if (activity.type !== 'individual') return [];

    const effectiveScores = getEffectiveScores();

    const summaries: TeamSummary[] = teams.map(team => {
      const teamParticipants = participants.filter(p =>
        p.team_id === team.id && (format === 'score' || format === 'rounds' || p.id in effectiveScores)
      );
      const participantScores = teamParticipants.map(p => ({
        id: p.id,
        name: p.name,
        score: effectiveScores[p.id] || 0
      }));
      
      // Head-to-head: a team scores one win per match won, singles or doubles.
      const total_score = format === 'matches'
        ? lineupTally().teamWins[team.id] ?? 0
        : participantScores.reduce((sum, p) => sum + p.score, 0);
      
      return {
        team_id: team.id,
        team_name: team.name,
        total_score,
        participants: participantScores,
        placement_bonus: 0,
        individual_bonuses: [],
        total_individual_bonuses: 0,
        final_points: 0
      };
    });

    // Check if any actual scores have been entered (non-zero values)
    const hasActualScores = summaries.some(s => s.total_score > 0);
    
    // Only calculate bonuses and rankings if actual scores exist
    if (!hasActualScores) {
      return summaries;
    }

    // Calculate team placement bonuses based on team totals
    const sortedByTotal = [...summaries].sort((a, b) => b.total_score - a.total_score);
    
    const topTotal = sortedByTotal[0]?.total_score;
    const tiedTop = sortedByTotal.filter(s => s.total_score === topTotal).length > 1;
    sortedByTotal.forEach((summary, index) => {
      if (tiedTop) {
        // Level on top: tied teams split the win, everyone else takes the loss.
        summary.placement_bonus = summary.total_score === topTotal ? tiePoints(scoringRules) : scoringRules.teamLoss;
      } else if (index === 0 && sortedByTotal.length > 1) {
        summary.placement_bonus = scoringRules.teamWin; // 1st place team
      } else if (index === sortedByTotal.length - 1 && sortedByTotal.length > 1) {
        summary.placement_bonus = scoringRules.teamLoss; // Last place team
      } else {
        summary.placement_bonus = 0;
      }
    });

    // Calculate individual bonuses within each team
    const allParticipantScores = summaries.flatMap(s => 
      s.participants.map(p => ({ ...p, team_id: s.team_id, team_name: s.team_name }))
    ).sort((a, b) => b.score - a.score);

    // Create proper tie-aware rankings using dense ranking (1, 1, 2, 3...)
    const participantRankings = [];
    let currentRank = 1;
    
    for (let i = 0; i < allParticipantScores.length; i++) {
      const participant = allParticipantScores[i];
      
      // If this isn't the first participant and their score is different from the previous one,
      // increment rank by 1 (dense ranking)
      if (i > 0 && allParticipantScores[i - 1].score !== participant.score) {
        currentRank++;
      }
      
      participantRankings.push({
        ...participant,
        rank: currentRank
      });
    }

    // Count how many participants have each unique score to determine effective placements using dense ranking
    const uniqueScores = [...new Set(allParticipantScores.map(p => p.score))].sort((a, b) => b - a);
    const scoreToEffectivePlacement = new Map();
    let currentPlacement = 1;
    
    uniqueScores.forEach(score => {
      scoreToEffectivePlacement.set(score, currentPlacement);
      currentPlacement++; // Dense ranking: increment by 1 for each unique score
    });

    summaries.forEach(summary => {
      if (!bonusesOn) {
        summary.individual_bonuses = [];
        summary.total_individual_bonuses = 0;
        summary.final_points = summary.placement_bonus;
        return;
      }
      const individualBonuses: { participant: string; bonus: number; reason: string }[] = [];
      
      summary.participants.forEach(participant => {
        const participantRanking = participantRankings.find(p => p.id === participant.id);
        
        if (!participantRanking) return;
        
        const rank = participantRanking.rank;
        const effectivePlacement = scoreToEffectivePlacement.get(participantRanking.score);
        const totalParticipants = allParticipantScores.length;
        
        // Award bonuses based on effective placement to handle ties properly
        if (effectivePlacement === 1 && totalParticipants > 1) {
          // First place bonus (handles ties for first)
          individualBonuses.push({
            participant: participant.name,
            bonus: scoringRules.firstPlace,
            reason: rank === 1 && allParticipantScores.filter(p => p.score === participantRanking.score).length > 1 
              ? "1st Place Overall (Tied)" 
              : "1st Place Overall"
          });
        } else if (effectivePlacement === 2 && totalParticipants > 2) {
          // Second place bonus (effectively second even if rank is 3 due to tie)
          individualBonuses.push({
            participant: participant.name,
            bonus: scoringRules.secondPlace,
            reason: "2nd Place Overall"
          });
        }
        
        // Check if this is the last effective placement (handles ties for last place properly)
        const lastEffectivePlacement = Math.max(...Array.from(scoreToEffectivePlacement.values()));
        if (effectivePlacement === lastEffectivePlacement && totalParticipants > 2) {
          // Last place penalty (only if there are more than 2 participants)
          individualBonuses.push({
            participant: participant.name,
            bonus: scoringRules.lastPlace,
            reason: allParticipantScores.filter(p => p.score === participantRanking.score).length > 1 
              ? "Last Place Overall (Tied)" 
              : "Last Place Overall"
          });
        }
      });
      
      summary.individual_bonuses = individualBonuses;
      summary.total_individual_bonuses = individualBonuses.reduce((sum, bonus) => sum + bonus.bonus, 0);
      summary.final_points = summary.placement_bonus + summary.total_individual_bonuses;
    });

    return summaries;
  };

  const teamIdsKey = teams.map(t => t.id).join();
  const setSeries = (next: Series | null) => {
    seriesDirty.current = true;
    setSeriesState(next);
    if (next) setSelectedWinnerTeam(seriesWinner(next, teams.map(t => t.id)) ?? '');
  };
  useEffect(() => {
    if (!seriesDirty.current) return;
    const id = window.setTimeout(() => {
      supabase.from('activities').update({ lineup: (series ? { series } : null) as unknown as Json }).eq('id', activity.id).then(({ error }) => {
        if (error) toast({ title: "Couldn't save the series", variant: 'destructive' });
      });
    }, 500);
    return () => window.clearTimeout(id);
  }, [series, activity.id, teamIdsKey]);

  const toggleBonuses = async (on: boolean) => {
    setBonusesOn(on);
    const { error } = await supabase.from('activities').update({ individual_bonuses: on }).eq('id', activity.id);
    if (error) {
      setBonusesOn(!on);
      toast({ title: "Couldn't change player bonuses", variant: 'destructive' });
    }
  };

  useEffect(() => {
    if (!lineupDirty.current || format !== 'matches') return;
    const id = window.setTimeout(() => {
      supabase.from('activities').update({ lineup: matches as unknown as Json }).eq('id', activity.id).then(({ error }) => {
        if (error) toast({ title: "Couldn't save the lineup", description: 'Your changes are still here; try again.', variant: 'destructive' });
      });
    }, 500);
    return () => window.clearTimeout(id);
  }, [matches, format, activity.id]);

  const saveScores = async () => {
    setSaving(true);
    try {
      const scoreInserts: ScoreInsert[] = [];

      if (activity.type === 'team') {
        // Team competition scoring
        if (useCustomScores) {
          // Custom scoring mode
          for (const [teamId, score] of Object.entries(teamScores)) {
            if (score > 0) {
              scoreInserts.push({
                activity_id: activity.id,
                team_id: teamId,
                participant_id: null,
                value: score,
                individual_score: null,
                score_type: 'team',
                points_earned: score
              });
            }
          }
        } else if (selectedWinnerTeam) {
          // Win/lose mode; a series stores games won per team
          scoreInserts.push(...winLossTeamScores(
            activity.id, teams, selectedWinnerTeam, scoringRules,
            series && series.bestOf > 1 ? seriesWins(series, teams.map(t => t.id)) : undefined,
          ));
        }
      } else {
        // Individual competition scoring
        const teamSummaries = calculateTeamSummaries();

        // Insert individual scores. individual_score is always higher-is-better;
        // value keeps the raw place (placement) or losses (matches) for display.
        for (const [participantId, score] of Object.entries(getEffectiveScores())) {
          if ((format === 'score' || format === 'rounds') && !(score > 0)) continue;
          const participant = participants.find(p => p.id === participantId);
          scoreInserts.push({
            activity_id: activity.id,
            team_id: participant?.team_id || null,
            participant_id: participantId,
            value: format === 'placement' ? individualScores[participantId] : format === 'matches' ? getLosses(participantId) : null,
            individual_score: score,
            score_type: 'individual',
            points_earned: 0
          });
        }
        
        // Insert team totals with points
        for (const summary of teamSummaries) {
          scoreInserts.push({
            activity_id: activity.id,
            team_id: summary.team_id,
            participant_id: null,
            value: summary.total_score,
            individual_score: null,
            score_type: 'team',
            points_earned: summary.final_points
          });
        }
      }

      // Calculate winner based on activity type
      let winner = '';
      if (activity.type === 'team') {
        // For team activities, find team with highest points
        if (selectedWinnerTeam) {
          const winningTeam = teams.find(t => t.id === selectedWinnerTeam);
          winner = winningTeam?.name || '';
        }
      } else {
        // For individual activities, find team with highest total points
        const teamSummaries = calculateTeamSummaries();
        const sortedSummaries = teamSummaries.sort((a, b) => b.final_points - a.final_points);
        const levelOnTop = sortedSummaries.length > 1 && sortedSummaries[0].final_points === sortedSummaries[1].final_points;
        if (sortedSummaries.length > 0 && sortedSummaries[0].final_points > 0 && !levelOnTop) {
          winner = sortedSummaries[0].team_name;
        }
      }

      // Head-to-head activities rewrite their matches between clearing and inserting scores
      const rewriteMatches = async () => {
        const { error: deleteMatchesError } = await supabase
          .from('matches')
          .delete()
          .eq('activity_id', activity.id);
        if (deleteMatchesError) throw deleteMatchesError;

        const rows = toMatchRows(matches, activity.id);
        if (rows.length > 0) {
          const { error: matchesError } = await supabase.from('matches').insert(rows);
          if (matchesError) throw matchesError;
        }
      };

      // Replace scores, mark the activity completed, recalculate team totals
      await saveActivityResults({
        activityId: activity.id,
        teamIds: teams.map(t => t.id),
        scoreInserts,
        winner,
        afterDelete: activity.type !== 'team' && format === 'matches' ? rewriteMatches : undefined,
      });

      toast({
        title: "Scores Saved!",
        description: `Scores for ${activity.name} have been saved successfully`,
      });

      onScoresUpdated();
      onClose();
      // Saved: play the recap here and on phones. Never throws, never blocks.
      recapHost.afterSave(activity.id);

    } catch (error) {
      console.error('Error saving scores:', error);
      toast({
        title: "Error",
        description: "Failed to save scores",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Dialog open={true} onOpenChange={onClose}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle className="sr-only">{activity.name}: loading scores</DialogTitle>
          <div className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading...
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const isTrivia = activity.format === 'trivia';

  if (playingTrivia) {
    return (
      <Suspense
        fallback={
          <div className="fixed inset-0 z-50 flex items-center justify-center gap-2 bg-background text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading questions...
          </div>
        }
      >
        <TriviaGame
          activity={activity}
          competitionId={competitionId}
          teams={teams}
          onClose={() => setPlayingTrivia(false)}
          onSaved={() => {
            onScoresUpdated();
            onClose();
            recapHost.afterSave(activity.id);
          }}
        />
      </Suspense>
    );
  }

  const teamSummaries = activity.type === 'individual' ? calculateTeamSummaries() : [];

  const deltaClass = (n: number) => n > 0 ? 'text-success' : n < 0 ? 'text-destructive' : 'text-muted-foreground';
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

  const podiumStyles: Record<number, { block: string; text: string; height: string }> = {
    1: { block: 'bg-gold/15 border-gold/30', text: 'text-gold', height: 'h-20' },
    2: { block: 'bg-silver/15 border-silver/30', text: 'text-silver', height: 'h-14' },
    3: { block: 'bg-bronze/15 border-bronze/30', text: 'text-bronze', height: 'h-10' },
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-7xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="space-y-2">
          <DialogTitle className="text-xl font-semibold tracking-tight">{activity.name}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={activity.type === 'team' ? 'default' : 'secondary'}>
                {activity.type === 'team' ? 'Team competition' : 'Individual scores'}
              </Badge>
              {activity.unit && (
                <Badge variant="outline">
                  Unit: {activity.unit}
                </Badge>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {activity.type === 'team' ? (
            // Team scoring
            <div className="space-y-5">
              {isTrivia && (
                <div className="flex flex-col gap-4 rounded-xl border border-primary/25 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <ListChecks className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold tracking-tight text-foreground">Host it here</p>
                      <p className="text-sm text-muted-foreground">
                        {hasSavedTriviaGame(activity.id)
                          ? 'A game is in progress on this device. Pick up where you left off.'
                          : 'Run the questions full screen, award each one, and the result saves itself.'}
                      </p>
                    </div>
                  </div>
                  <Button size="lg" onClick={() => setPlayingTrivia(true)} className="shrink-0">
                    <Play className="h-4 w-4" />
                    {hasSavedTriviaGame(activity.id) ? 'Resume trivia' : 'Play trivia'}
                  </Button>
                </div>
              )}
              {isTrivia && (
                <p className="label">Or enter the result by hand</p>
              )}
              <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface-2 px-4 py-3">
                <Label htmlFor="custom-scores" className="text-sm font-normal text-muted-foreground">
                  Use custom scores instead of win/lose
                </Label>
                <Switch
                  id="custom-scores"
                  checked={useCustomScores}
                  onCheckedChange={setUseCustomScores}
                />
              </div>

              {useCustomScores ? (
                // Custom scoring mode
                <div className="divide-y divide-border rounded-xl border border-border bg-card">
                  {teams.map(team => (
                    <div key={team.id} className="flex items-center gap-4 px-4 py-3">
                      <Label className="w-32 shrink-0 truncate text-sm font-medium text-foreground">{team.name}</Label>
                      <Input
                        type="number"
                        placeholder={`Enter ${activity.unit || 'score'}`}
                        value={teamScores[team.id] || ''}
                        onChange={(e) => updateTeamScore(team.id, e.target.value)}
                        className="tabular font-mono"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                // Win/lose mode
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Select the winning team. Winner gets <span className="tabular font-medium text-foreground">+{scoringRules.teamWin}</span> pts, loser gets <span className="tabular font-medium text-foreground">+{scoringRules.teamLoss}</span> pts.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {teams.map(team => {
                      const selected = selectedWinnerTeam === team.id;
                      return (
                        <button
                          key={team.id}
                          type="button"
                          onClick={() => setSelectedWinnerTeam(team.id)}
                          className={`flex items-center justify-between rounded-xl border px-5 py-4 text-left transition-colors active:scale-[0.98] ${
                            selected
                              ? 'border-primary bg-primary/10'
                              : 'border-border bg-card hover:border-muted-foreground/30 hover:bg-accent'
                          }`}
                        >
                          <span className={`text-base font-semibold tracking-tight ${selected ? 'text-foreground' : 'text-muted-foreground'}`}>
                            {team.name}
                          </span>
                          {selected && (
                            <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
                              <Crown className="h-4 w-4" />
                              Winner
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-2 pt-2">
                    <p className="text-sm font-medium text-foreground">Played as</p>
                    <div className="flex flex-wrap gap-1.5">
                      {SERIES_OPTIONS.map(n => {
                        const on = (series?.bestOf ?? 1) === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setSeries(n === 1 ? null : { bestOf: n, games: (series?.games ?? []).slice(0, n) })}
                            className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-primary/60'}`}
                          >
                            {n === 1 ? 'One game' : `Best of ${n}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {series && series.bestOf > 1 && (
                    <SeriesTracker series={series} teams={teams} onChange={setSeries} />
                  )}
                </div>
              )}
            </div>
          ) : (
            // Individual scoring
            <div className={format === 'matches' ? 'grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]' : 'grid gap-6 md:grid-cols-3'}>
              <div className="space-y-4">
                {format === 'matches' ? (
                  <MatchLineup matches={matches} onChange={setMatches} participants={participants} teams={teams} />
                ) : (
                <>
                <div>
                  <div className="label">{format === 'placement' ? 'Placement' : format === 'rounds' ? 'Rounds' : 'Scores'}</div>
                  <h3 className="text-lg font-semibold tracking-tight">
                    {format === 'placement' ? 'Finishing places' : format === 'rounds' ? 'Rounds won' : 'Individual scores'}
                  </h3>
                  {format === 'rounds' && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Tap + each time someone wins a round. Team total is everyone's wins added up.
                    </p>
                  )}
                  {format === 'score' && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Team total adds up every player's {activity.unit || 'score'}. Highest total wins.
                    </p>
                  )}
                  {format === 'placement' && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Enter each player's place (1 = first). Leave blank if they didn't play.
                    </p>
                  )}
                </div>
                {teams.map(team => {
                  const teamParticipants = participants.filter(p => p.team_id === team.id);
                  return (
                    <Card key={team.id} className="shadow-none">
                      <CardHeader className="p-5 pb-3">
                        <CardTitle className="text-sm font-semibold tracking-tight">{team.name}</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2 p-5 pt-0">
                        {teamParticipants.map(participant => (
                          <div key={participant.id} className="flex items-center gap-3">
                            <Avatar traits={participant.avatar} name={participant.name} colorKey={participant.team_id} size="sm" decorative />
                            <Label className="w-24 shrink-0 truncate text-sm font-normal text-muted-foreground">{participant.name}</Label>
                            {format === 'rounds' ? (
                              <div className="flex flex-1 items-center justify-end gap-2">
                                <Button
                                  type="button" variant="outline" size="icon" className="h-9 w-9"
                                  aria-label={`Remove a win from ${participant.name}`}
                                  disabled={!individualScores[participant.id]}
                                  onClick={() => setIndividualScores(prev => ({ ...prev, [participant.id]: Math.max((prev[participant.id] || 0) - 1, 0) }))}
                                >
                                  <Minus className="h-4 w-4" />
                                </Button>
                                <span className="tabular w-8 text-center font-mono text-lg font-semibold text-foreground" aria-live="polite">
                                  {individualScores[participant.id] || 0}
                                </span>
                                <Button
                                  type="button" size="icon" className="h-9 w-9"
                                  aria-label={`Add a win for ${participant.name}`}
                                  onClick={() => setIndividualScores(prev => ({ ...prev, [participant.id]: (prev[participant.id] || 0) + 1 }))}
                                >
                                  <Plus className="h-4 w-4" />
                                </Button>
                              </div>
                            ) : (
                            <Input
                              type="number"
                              min={format === 'placement' ? 1 : undefined}
                              placeholder={format === 'placement' ? '#' : activity.unit || 'score'}
                              aria-label={`${format === 'placement' ? 'Place' : activity.unit || 'Score'} for ${participant.name}`}
                              title={format === 'placement' ? 'Place' : activity.unit || 'Score'}
                              value={individualScores[participant.id] || ''}
                              onChange={(e) => updateIndividualScore(participant.id, e.target.value)}
                              className="tabular min-w-[4.5rem] flex-1 font-mono"
                            />
                            )}
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  );
                })}
                </>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="label">Breakdown</div>
                  <h3 className="text-lg font-semibold tracking-tight">Team points</h3>
                </div>
                <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface-2 px-3 py-2.5">
                  <Label htmlFor="individual-bonuses" className="text-sm font-normal text-muted-foreground">
                    <span className="block font-medium text-foreground">Player bonuses</span>
                    {bonusesOn
                      ? `Best players earn +${scoringRules.firstPlace}/+${scoringRules.secondPlace}, last ${scoringRules.lastPlace}, on top of the team result.`
                      : 'Off: only the team result counts.'}
                  </Label>
                  <Switch id="individual-bonuses" checked={bonusesOn} onCheckedChange={toggleBonuses} />
                </div>
                {teamSummaries.length > 0 && (
                  <div className="space-y-3">
                    {teamSummaries
                      .sort((a, b) => b.total_score - a.total_score)
                      .map((summary, index) => (
                        <div key={summary.team_id} className="rounded-xl border border-border bg-card p-4">
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="tabular font-mono text-xs text-muted-foreground">#{index + 1}</span>
                              <span className="truncate font-semibold tracking-tight text-foreground">{summary.team_name}</span>
                            </div>
                            <span className="tabular shrink-0 font-mono text-xs text-muted-foreground">
                              {summary.total_score} {totalLabel}
                            </span>
                          </div>

                          <div className="space-y-2 text-sm">
                            <div className="flex items-center justify-between">
                              <span className="text-muted-foreground">Team placement</span>
                              <span className={`tabular font-mono font-medium ${deltaClass(summary.placement_bonus)}`}>
                                {signed(summary.placement_bonus)}
                              </span>
                            </div>

                            <div className="flex items-center justify-between">
                              <span className="text-muted-foreground">Individual bonuses</span>
                              <span className={`tabular font-mono font-medium ${deltaClass(summary.total_individual_bonuses)}`}>
                                {signed(summary.total_individual_bonuses)}
                              </span>
                            </div>
                            {summary.individual_bonuses.length > 0 && (
                              <div className="space-y-1 rounded-lg bg-surface-2 px-3 py-2">
                                {summary.individual_bonuses.map((bonus, idx) => (
                                  <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                                    <span className="min-w-0 truncate text-muted-foreground">
                                      <span className="font-semibold text-foreground">{bonus.participant}</span> {bonus.reason}
                                    </span>
                                    <span className={`tabular shrink-0 font-mono ${deltaClass(bonus.bonus)}`}>
                                      {signed(bonus.bonus)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="mt-3 flex items-end justify-between border-t border-border pt-3">
                            <span className="label">Points earned</span>
                            <span className={`tabular text-3xl font-semibold tracking-tight ${summary.final_points > 0 ? 'text-primary' : summary.final_points < 0 ? 'text-destructive' : 'text-foreground'}`}>
                              {signed(summary.final_points)}
                              <span className="ml-1 text-sm font-normal text-muted-foreground">pts</span>
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Individual Leaderboard & Podium */}
              <div className="space-y-4">
                <div>
                  <div className="label flex items-center gap-1.5">
                    <Trophy className="h-3.5 w-3.5" />
                    Rankings
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight">Individual leaderboard</h3>
                </div>

                {(() => {
                  // Get all participants with scores, sorted by score descending
                  const effectiveScores = getEffectiveScores();
                  const allParticipantsWithScores = participants
                    .map(p => ({
                      ...p,
                      score: effectiveScores[p.id] || 0,
                      team_name: teams.find(t => t.id === p.team_id)?.name || 'Unknown'
                    }))
                    .filter(p => format === 'score' || format === 'rounds' ? p.score > 0 : p.id in effectiveScores)
                    .sort((a, b) => b.score - a.score);

                  if (allParticipantsWithScores.length === 0) {
                    return (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-12 text-center">
                        <Trophy className="mb-3 h-8 w-8 text-muted-foreground/40" />
                        <p className="text-sm text-muted-foreground">
                          {format === 'matches' ? 'Add matches to see the leaderboard.' : 'Enter scores to see the leaderboard.'}
                        </p>
                      </div>
                    );
                  }

                  // Add proper tie-aware ranking using dense ranking (1, 1, 2, 3...)
                  const participantsWithRanks = [];
                  let currentRank = 1;
                  for (let i = 0; i < allParticipantsWithScores.length; i++) {
                    const participant = allParticipantsWithScores[i];
                    
                    // If this isn't the first participant and their score is different from the previous one,
                    // increment rank by 1 (dense ranking)
                    if (i > 0 && allParticipantsWithScores[i - 1].score !== participant.score) {
                      currentRank++;
                    }
                    
                    participantsWithRanks.push({
                      ...participant,
                      displayRank: currentRank
                    });
                  }

                  // Separate podium (rank 1-3) from others
                  const podiumParticipants = participantsWithRanks.filter(p => p.displayRank <= 3);
                  const restOfParticipants = participantsWithRanks.filter(p => p.displayRank > 3);

                  return (
                    <div className="space-y-4">
                      {/* Podium */}
                      <div className="rounded-xl border border-border bg-card p-5">
                        <div className="label mb-4 text-center">Podium</div>
                        <div className="flex flex-wrap items-end justify-center gap-3">
                          {/* Group participants by rank for proper tie display */}
                          {[1, 2, 3].map(rank => {
                            const playersAtRank = podiumParticipants.filter(p => p.displayRank === rank);
                            if (playersAtRank.length === 0) return null;
                            const style = podiumStyles[rank];

                            return playersAtRank.map((participant) => (
                              <div key={participant.id} className="flex w-20 flex-col items-center text-center">
                                <Avatar traits={participant.avatar} name={participant.name} colorKey={participant.team_id} size={rank === 1 ? 48 : 40} decorative className="mb-1.5" />
                                <div className={`mb-1 w-20 truncate text-sm ${rank === 1 ? 'font-semibold text-foreground' : 'font-medium text-foreground/90'}`} title={participant.name}>
                                  {participant.name}
                                </div>
                                <div className="tabular mb-0.5 font-mono text-xs text-muted-foreground">
                                  {scoreLabel(participant.id, participant.score)}
                                </div>
                                <div className="mb-2 w-20 truncate text-[11px] text-muted-foreground/70" title={participant.team_name}>
                                  {participant.team_name}
                                </div>
                                <div className={`flex w-16 items-start justify-center rounded-t-lg border pt-2 ${style.block} ${style.height}`}>
                                  <span className={`tabular font-semibold ${style.text} ${rank === 1 ? 'text-xl' : 'text-base'}`}>
                                    {rank}
                                  </span>
                                </div>
                              </div>
                            ));
                          })}
                        </div>
                      </div>

                      {/* Rest of participants */}
                      {restOfParticipants.length > 0 && (
                        <div className="rounded-xl border border-border bg-card">
                          <div className="label px-4 pt-4 pb-2">Other participants</div>
                          <div className="divide-y divide-border">
                            {restOfParticipants.map((participant) => (
                              <div key={participant.id} className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-accent">
                                <div className="flex min-w-0 items-center gap-3">
                                  <span className="tabular w-5 shrink-0 font-mono text-xs text-muted-foreground">
                                    {participant.displayRank}
                                  </span>
                                  <Avatar traits={participant.avatar} name={participant.name} colorKey={participant.team_id} size="sm" decorative />
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-medium text-foreground">{participant.name}</div>
                                    <div className="truncate text-[11px] text-muted-foreground/70">{participant.team_name}</div>
                                  </div>
                                </div>
                                <span className="tabular shrink-0 font-mono text-xs text-muted-foreground">
                                  {scoreLabel(participant.id, participant.score)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 border-t border-border pt-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={saveScores} disabled={saving}>
            {saving ? 'Saving...' : 'Save scores'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ScoreEntry;
