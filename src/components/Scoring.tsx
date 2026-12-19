
import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Settings, Save, RefreshCw, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface ScoringRules {
  teamWin: number;
  teamLoss: number;
  firstPlace: number;
  secondPlace: number;
  lastPlace: number;
}

const Scoring = ({ competitionCode, competitionId }: { competitionCode: string, competitionId: string }) => {
  const [scoringRules, setScoringRules] = useState<ScoringRules>({
    teamWin: 50,
    teamLoss: 0,
    firstPlace: 10,
    secondPlace: 5,
    lastPlace: -5
  });

  // Raw text the user is typing in each rule input, so that '' or '-' can be
  // held while editing instead of snapping to 0.
  const [ruleDrafts, setRuleDrafts] = useState<Record<keyof ScoringRules, string>>({
    teamWin: '50',
    teamLoss: '0',
    firstPlace: '10',
    secondPlace: '5',
    lastPlace: '-5'
  });

  const [hasChanges, setHasChanges] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);

  useEffect(() => {
    loadScoringRules();
  }, [competitionId]);

  const toDrafts = (rules: ScoringRules): Record<keyof ScoringRules, string> => ({
    teamWin: String(rules.teamWin),
    teamLoss: String(rules.teamLoss),
    firstPlace: String(rules.firstPlace),
    secondPlace: String(rules.secondPlace),
    lastPlace: String(rules.lastPlace)
  });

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
        const loadedRules: ScoringRules = {
          teamWin: data.team_win_points,
          teamLoss: data.team_loss_points,
          firstPlace: data.first_place_bonus,
          secondPlace: data.second_place_bonus,
          lastPlace: data.last_place_penalty
        };
        setScoringRules(loadedRules);
        setRuleDrafts(toDrafts(loadedRules));
      } else {
        // No scoring rules found, create default ones
        await createDefaultScoringRules();
      }
    } catch (error) {
      console.error('Error loading scoring rules:', error);
      toast({
        title: "Error",
        description: "Failed to load scoring rules. Using defaults.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const createDefaultScoringRules = async () => {
    try {
      const { error } = await supabase
        .from('scoring_rules')
        .insert({
          competition_id: competitionId,
          team_win_points: scoringRules.teamWin,
          team_loss_points: scoringRules.teamLoss,
          first_place_bonus: scoringRules.firstPlace,
          second_place_bonus: scoringRules.secondPlace,
          last_place_penalty: scoringRules.lastPlace
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error creating default scoring rules:', error);
    }
  };

  const updateRule = (key: keyof ScoringRules, value: string) => {
    setRuleDrafts(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
    // '' and '-' are pending input; only commit complete integers
    if (/^-?\d+$/.test(value.trim())) {
      const numValue = parseInt(value, 10);
      if (Number.isFinite(numValue)) {
        setScoringRules(prev => ({ ...prev, [key]: numValue }));
      }
    }
  };

  const commitRuleDraft = (key: keyof ScoringRules) => {
    if (!/^-?\d+$/.test(ruleDrafts[key].trim())) {
      setRuleDrafts(prev => ({ ...prev, [key]: String(scoringRules[key]) }));
    }
  };

  const recalculateExistingScores = async (newRules: ScoringRules) => {
    setRecalculating(true);
    try {
      // Get all completed activities and their scores
      const { data: activities, error: activitiesError } = await supabase
        .from('activities')
        .select('id, type')
        .eq('competition_id', competitionId)
        .eq('completed', true);

      if (activitiesError) throw activitiesError;

      if (!activities || activities.length === 0) {
        toast({
          title: "No scores to recalculate",
          description: "No completed activities found.",
        });
        return;
      }

      // For each activity, recalculate scores
      for (const activity of activities) {
        if (activity.type === 'team') {
          // Update team competition scores
          const { data: teamScores, error: teamScoresError } = await supabase
            .from('scores')
            .select('id, value, team_id')
            .eq('activity_id', activity.id)
            .eq('score_type', 'team')
            .not('team_id', 'is', null);

          if (teamScoresError) throw teamScoresError;

                     if (teamScores) {
             for (const score of teamScores) {
               const isWinner = (typeof score.value === 'number' && score.value === 1) || 
                                (typeof score.value === 'string' && score.value === '1');
               const newPoints = isWinner ? newRules.teamWin : newRules.teamLoss;
               
               const { error: updateError } = await supabase
                 .from('scores')
                 .update({ points_earned: newPoints })
                 .eq('id', score.id);

               if (updateError) throw updateError;
             }
           }
        } else if (activity.type === 'individual') {
          // Update individual competition scores
          const { data: individualScores, error: individualScoresError } = await supabase
            .from('scores')
            .select('id, value, score_type, team_id, participant_id')
            .eq('activity_id', activity.id);

          if (individualScoresError) throw individualScoresError;

          if (individualScores) {
                         // First, update team scores (win/loss)
             const teamScores = individualScores.filter(s => s.score_type === 'team' && s.team_id);
             for (const score of teamScores) {
               const isWinner = (typeof score.value === 'number' && score.value === 1) || 
                                (typeof score.value === 'string' && score.value === '1');
               const newPoints = isWinner ? newRules.teamWin : newRules.teamLoss;
              
              const { error: updateError } = await supabase
                .from('scores')
                .update({ points_earned: newPoints })
                .eq('id', score.id);

              if (updateError) throw updateError;
            }

            // Then, update individual bonus scores
            const bonusScores = individualScores.filter(s => s.score_type === 'individual' && s.participant_id);
            
            // Sort by individual_score to determine rankings
            const sortedBonusScores = bonusScores.sort((a, b) => {
              const aScore = parseFloat(String(a.value || '0'));
              const bScore = parseFloat(String(b.value || '0'));
              return bScore - aScore; // Higher scores first
            });

            // Calculate effective placements to handle ties properly using dense ranking
            const uniqueScores = [...new Set(sortedBonusScores.map(s => parseFloat(String(s.value || '0'))))].sort((a, b) => b - a);
            const scoreToEffectivePlacement = new Map();
            let currentPlacement = 1;
            
            uniqueScores.forEach(score => {
              scoreToEffectivePlacement.set(score, currentPlacement);
              currentPlacement++; // Dense ranking: increment by 1 for each unique score
            });

            for (let i = 0; i < sortedBonusScores.length; i++) {
              const score = sortedBonusScores[i];
              const scoreValue = parseFloat(String(score.value || '0'));
              const effectivePlacement = scoreToEffectivePlacement.get(scoreValue);
              const totalParticipants = sortedBonusScores.length;
              let bonusPoints = 0;

              if (effectivePlacement === 1 && totalParticipants > 1) {
                bonusPoints = newRules.firstPlace; // First place (handles ties)
              } else if (effectivePlacement === 2 && totalParticipants > 2) {
                bonusPoints = newRules.secondPlace; // Second place (effectively second even if rank is 3 due to tie)
              }
              
              // Check if this is the last effective placement (handles ties for last place properly)
              const lastEffectivePlacement = Math.max(...Array.from(scoreToEffectivePlacement.values()));
              if (effectivePlacement === lastEffectivePlacement && totalParticipants > 2) {
                bonusPoints = newRules.lastPlace; // Last place (can be in addition to other bonuses)
              }

              const { error: updateError } = await supabase
                .from('scores')
                .update({ points_earned: bonusPoints })
                .eq('id', score.id);

              if (updateError) throw updateError;
            }
          }
        }
      }

      // Recalculate team totals
      await recalculateTeamTotals();

      toast({
        title: "Scores Recalculated",
        description: "All existing scores have been updated with the new scoring rules.",
      });

    } catch (error) {
      console.error('Error recalculating scores:', error);
      toast({
        title: "Error",
        description: "Failed to recalculate existing scores. Please try again.",
        variant: "destructive",
      });
    } finally {
      setRecalculating(false);
    }
  };

  const recalculateTeamTotals = async () => {
    setRecalculating(true);
    try {
      // Get all teams for this competition
      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .select('id, name')
        .eq('competition_id', competitionId);

      if (teamsError) throw teamsError;

      if (teams) {
        for (const team of teams) {
          // Calculate total score for this team
          const { data: teamScores, error: scoresError } = await supabase
            .from('scores')
            .select('points_earned')
            .eq('team_id', team.id);

          if (scoresError) throw scoresError;

          const totalScore = teamScores?.reduce((sum, score) => sum + score.points_earned, 0) || 0;

          // Update team total
          const { error: updateError } = await supabase
            .from('teams')
            .update({ total_score: totalScore })
            .eq('id', team.id);

          if (updateError) throw updateError;
        }
      }

      toast({
        title: "Team Totals Fixed!",
        description: "All team totals have been recalculated from scratch.",
      });

    } catch (error) {
      console.error('Error recalculating team totals:', error);
      toast({
        title: "Error",
        description: "Failed to recalculate team totals. Please try again.",
        variant: "destructive",
      });
    } finally {
      setRecalculating(false);
    }
  };

  const saveRules = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from('scoring_rules')
        .upsert({
          competition_id: competitionId,
          team_win_points: scoringRules.teamWin,
          team_loss_points: scoringRules.teamLoss,
          first_place_bonus: scoringRules.firstPlace,
          second_place_bonus: scoringRules.secondPlace,
          last_place_penalty: scoringRules.lastPlace
        });

      if (error) throw error;

      setHasChanges(false);
      
      // Recalculate existing scores with new rules
      await recalculateExistingScores(scoringRules);

      toast({
        title: "Scoring Rules Saved",
        description: "Your scoring configuration has been updated and all scores recalculated.",
      });
    } catch (error) {
      console.error('Error saving scoring rules:', error);
      toast({
        title: "Error",
        description: "Failed to save scoring rules. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const resetToDefaults = () => {
    const defaults: ScoringRules = {
      teamWin: 50,
      teamLoss: 0,
      firstPlace: 10,
      secondPlace: 5,
      lastPlace: -5
    };
    setScoringRules(defaults);
    setRuleDrafts(toDrafts(defaults));
    setHasChanges(true);
  };

  if (loading) {
    return <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">Loading scoring configuration...</div>;
  }

  const renderRuleRow = (key: keyof ScoringRules, id: string, label: string, description: string) => (
    <div className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        value={ruleDrafts[key]}
        onChange={(e) => updateRule(key, e.target.value)}
        onBlur={() => commitRuleDraft(key)}
        className="w-24 shrink-0 text-right font-mono tabular"
      />
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Settings className="h-3.5 w-3.5" />
            Settings
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">Scoring Configuration</h2>
          <p className="text-sm text-muted-foreground">Customize point values for your competition</p>
        </div>
        {hasChanges && (
          <Button onClick={saveRules} disabled={saving}>
            {saving ? (
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Team Competition Scoring */}
        <Card className="shadow-none">
          <CardHeader className="p-5 pb-3">
            <p className="eyebrow">Team</p>
            <CardTitle className="mt-1 text-base font-semibold tracking-tight">Team Competition Scoring</CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <div className="divide-y divide-border">
              {renderRuleRow('teamWin', 'team-win', 'Team Win Points', 'Points awarded to the winning team')}
              {renderRuleRow('teamLoss', 'team-loss', 'Team Loss Points', 'Points awarded to the losing team')}
            </div>
          </CardContent>
        </Card>

        {/* Individual Competition Scoring */}
        <Card className="shadow-none">
          <CardHeader className="p-5 pb-3">
            <p className="eyebrow">Individual</p>
            <CardTitle className="mt-1 text-base font-semibold tracking-tight">Individual Competition Bonuses</CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <div className="divide-y divide-border">
              {renderRuleRow('firstPlace', 'first-place', '1st Place Bonus', 'Additional points for individual 1st place')}
              {renderRuleRow('secondPlace', 'second-place', '2nd Place Bonus', 'Additional points for individual 2nd place')}
              {renderRuleRow('lastPlace', 'last-place', 'Last Place Penalty', 'Points deducted for individual last place')}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Scoring Examples */}
      <Card className="shadow-none">
        <CardHeader className="p-5 pb-3">
          <p className="eyebrow">Preview</p>
          <CardTitle className="mt-1 text-base font-semibold tracking-tight">Scoring Examples</CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <div className="space-y-4">
            <div className="rounded-lg bg-surface-2 px-4 py-3">
              <h4 className="text-sm font-semibold">Team Competition Example</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Beer Pong: Team Alpha wins → Team Alpha gets <span className="font-mono tabular text-primary">+{scoringRules.teamWin}</span> points, Team Beta gets <span className="font-mono tabular text-foreground">+{scoringRules.teamLoss}</span> points
              </p>
            </div>

            <Separator />

            <div className="rounded-lg bg-surface-2 px-4 py-3">
              <h4 className="text-sm font-semibold">Individual Competition Example</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                Push-ups: Team Alpha wins overall (more total push-ups) → Team Alpha gets <span className="font-mono tabular text-primary">+{scoringRules.teamWin}</span> points
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Plus individual bonuses: John (1st place) adds <span className="font-mono tabular text-foreground">+{scoringRules.firstPlace}</span> to his team, 
                Sarah (2nd place) adds <span className="font-mono tabular text-foreground">+{scoringRules.secondPlace}</span> to her team, 
                Mike (last place) loses <span className="font-mono tabular text-destructive">{Math.abs(scoringRules.lastPlace)}</span> from his team
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Maintenance */}
      <div className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p className="text-sm font-medium">Team Total Fix</p>
            <p className="text-sm text-muted-foreground">
              If team totals seem incorrect, recalculate them from scratch.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button 
            onClick={recalculateTeamTotals} 
            disabled={recalculating}
            variant="outline"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${recalculating ? 'animate-spin' : ''}`} />
            {recalculating ? 'Recalculating...' : 'Fix Team Totals'}
          </Button>
          <Button variant="ghost" onClick={resetToDefaults}>
            Reset to Defaults
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Scoring;
