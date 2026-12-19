import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Plus, Trophy, Users, User, Edit, Trash2, AlertTriangle, Check, Crown, Clapperboard, Loader2, Settings2 } from "lucide-react";
import { ActivityIcon } from "./ActivityIcon";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import ScoreEntry from './ScoreEntry';
import ActivitySettingsDialog from './ActivitySettingsDialog';
import { useRecapHost } from './recap/RecapHost';
import { ActivityFormat, formatLabel } from '@/lib/activityFormat';

interface Activity {
  id: string;
  name: string;
  type: string;
  unit?: string;
  format?: string;
  completed: boolean;
  winner?: string;
  individual_bonuses?: boolean;
}

interface PresetActivity {
  name: string;
  type: string;
  unit: string;
  format?: ActivityFormat;
}

const Activities = ({ competitionCode, competitionId }: { competitionCode: string, competitionId: string }) => {
  const [activities, setActivities] = useState<Activity[]>([]);
  const recapHost = useRecapHost();
  const [replaying, setReplaying] = useState<string | null>(null);
  const replayRecap = async (activityId: string) => {
    setReplaying(activityId);
    try {
      await recapHost.replay(activityId);
    } finally {
      setReplaying(null);
    }
  };
  const [newActivity, setNewActivity] = useState({
    name: '',
    type: 'team' as string,
    unit: '',
    format: 'score' as ActivityFormat
  });
  const [isAddingActivity, setIsAddingActivity] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [settingsFor, setSettingsFor] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadActivities();
  }, [competitionId]);

  // Helper function to recalculate all team totals from scratch
  const recalculateAllTeamTotals = async () => {
    try {
      // Get all teams for this competition
      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .select('id, name')
        .eq('competition_id', competitionId);

      if (teamsError) throw teamsError;

      if (teams) {
        for (const team of teams) {
          // Calculate total score for this team from all remaining scores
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
    } catch (error) {
      console.error('Error recalculating team totals:', error);
    }
  };

  const loadActivities = async () => {
    try {
      const { data, error } = await supabase
        .from('activities')
        .select('*')
        .eq('competition_id', competitionId)
        // Schedule order (the order they were added). Without it Postgres returns rows in
        // storage order, which shuffles an activity to the end each time it is saved.
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });

      if (error) throw error;

      setActivities(data || []);
      
      // Ensure team totals are accurate on load (silent recalculation)
      await recalculateAllTeamTotals();
    } catch (error) {
      console.error('Error loading activities:', error);
      toast({
        title: "Error",
        description: "Failed to load activities",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const addActivity = async () => {
    if (!newActivity.name.trim()) return;

    try {
      const { data, error } = await supabase
        .from('activities')
        .insert([
          {
            competition_id: competitionId,
            name: newActivity.name,
            type: newActivity.type,
            unit: newActivity.type === 'individual' && newActivity.format === 'score' ? newActivity.unit || null : null,
            format: newActivity.type === 'individual'
              ? newActivity.format
              : newActivity.format === 'trivia' ? 'trivia' : 'score',
            // Head-to-head defaults to "team with the most wins": no extra per-player bonuses.
            individual_bonuses: !(newActivity.type === 'individual' && newActivity.format === 'matches'),
          }
        ])
        .select()
        .single();

      if (error) throw error;

      setActivities([...activities, data]);
      setNewActivity({ name: '', type: 'team', unit: '', format: 'score' });
      setIsAddingActivity(false);

      toast({
        title: "Activity Added",
        description: `${newActivity.name} has been added to the competition`,
      });
    } catch (error) {
      console.error('Error adding activity:', error);
      toast({
        title: "Error",
        description: "Failed to add activity",
        variant: "destructive",
      });
    }
  };

  const presetActivities: PresetActivity[] = [
    { name: 'Ping Pong', type: 'individual', unit: '', format: 'matches' },
    { name: 'Push-ups', type: 'individual', unit: 'count' },
    { name: 'Plank', type: 'individual', unit: 'seconds' },
    { name: 'Grip Test', type: 'individual', unit: 'number' },
    { name: 'Arm Wrestle', type: 'individual', unit: '', format: 'matches' },
    { name: 'Kahoot Trivia', type: 'team', unit: '', format: 'trivia' },
    { name: 'Wikipedia Race', type: 'individual', unit: '', format: 'rounds' },
    { name: 'Tapple', type: 'individual', unit: '', format: 'matches' },
    { name: 'Blind Soda Taste Test', type: 'individual', unit: 'correct' },
    { name: 'Pool', type: 'individual', unit: '', format: 'matches' },
    { name: 'Beer Pong', type: 'individual', unit: '', format: 'matches' },
    { name: 'Flip Cup', type: 'team', unit: '' },
  ];

  const addPresetActivity = async (preset: PresetActivity) => {
    try {
      const { data, error } = await supabase
        .from('activities')
        .insert([
          {
            competition_id: competitionId,
            name: preset.name,
            type: preset.type,
            unit: preset.unit || null,
            format: preset.format || 'score',
            individual_bonuses: preset.format !== 'matches',
          }
        ])
        .select()
        .single();

      if (error) throw error;

      setActivities([...activities, data]);

      toast({
        title: "Activity Added",
        description: `${preset.name} has been added to the competition`,
      });
    } catch (error) {
      console.error('Error adding preset activity:', error);
      toast({
        title: "Error",
        description: "Failed to add activity",
        variant: "destructive",
      });
    }
  };

  const deleteActivity = async (activity: Activity) => {
    if (!activity) return;
    
    setIsDeleting(true);
    try {
      // Delete all scores for this activity
      const { error: deleteScoresError } = await supabase
        .from('scores')
        .delete()
        .eq('activity_id', activity.id);

      if (deleteScoresError) throw deleteScoresError;

      // Delete the activity itself
      const { error: deleteActivityError } = await supabase
        .from('activities')
        .delete()
        .eq('id', activity.id);

      if (deleteActivityError) throw deleteActivityError;

      // Recalculate all team totals from scratch
      await recalculateAllTeamTotals();

      // Update local state
      setActivities(activities.filter(a => a.id !== activity.id));
      setDeletingActivity(null);

      toast({
        title: "Activity Deleted",
        description: `${activity.name} has been removed and team totals recalculated`,
      });

    } catch (error) {
      console.error('Error deleting activity:', error);
      toast({
        title: "Error",
        description: "Failed to delete activity. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">Loading activities...</div>;
  }

  const availablePresets = presetActivities.filter(preset => !activities.some(activity => activity.name === preset.name));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Competition</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">Activities</h2>
          <p className="text-sm text-muted-foreground">Manage your competition activities</p>
        </div>
        <Dialog open={isAddingActivity} onOpenChange={setIsAddingActivity}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Activity
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Activity</DialogTitle>
              <DialogDescription>
                Create a custom activity for your competition
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="activity-name">Activity Name</Label>
                <Input
                  id="activity-name"
                  value={newActivity.name}
                  onChange={(e) => setNewActivity({ ...newActivity, name: e.target.value })}
                  placeholder="e.g., Arm Wrestling"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="activity-type">Activity Type</Label>
                <Select 
                  value={newActivity.type} 
                  onValueChange={(value: string) => 
                    setNewActivity({ ...newActivity, type: value, format: 'score' })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="team">Team Competition</SelectItem>
                    <SelectItem value="individual">Individual Scores</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {newActivity.type === 'individual' && (
                <div className="space-y-1.5">
                  <Label htmlFor="activity-format">Scoring Format</Label>
                  <Select
                    value={newActivity.format}
                    onValueChange={(value: string) =>
                      setNewActivity({ ...newActivity, format: value as ActivityFormat })
                    }
                  >
                    <SelectTrigger id="activity-format">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="score">Score (higher is better)</SelectItem>
                      <SelectItem value="placement">Placement (1st, 2nd, 3rd...)</SelectItem>
                      <SelectItem value="matches">Head-to-head (singles or doubles lineup)</SelectItem>
                      <SelectItem value="rounds">Rounds won (tally wins per player)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {newActivity.type === 'team' && (
                <div className="space-y-1.5">
                  <Label htmlFor="activity-team-format">Scoring Format</Label>
                  <Select
                    value={newActivity.format === 'trivia' ? 'trivia' : 'score'}
                    onValueChange={(value: string) =>
                      setNewActivity({ ...newActivity, format: value as ActivityFormat })
                    }
                  >
                    <SelectTrigger id="activity-team-format">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="score">Win / lose (or best-of series)</SelectItem>
                      <SelectItem value="trivia">Trivia (hosted in the app)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {newActivity.type === 'individual' && newActivity.format === 'score' && (
                <div className="space-y-1.5">
                  <Label htmlFor="activity-unit">Unit of Measurement</Label>
                  <Input
                    id="activity-unit"
                    value={newActivity.unit}
                    onChange={(e) => setNewActivity({ ...newActivity, unit: e.target.value })}
                    placeholder="e.g., seconds, count, points"
                  />
                  <p className="text-xs text-muted-foreground">
                    Each team's total adds up every player's score (e.g. all push-up reps or plank seconds). Highest total wins.
                  </p>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsAddingActivity(false)}>
                Cancel
              </Button>
              <Button onClick={addActivity}>Add Activity</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Quick Add Presets */}
      {availablePresets.length > 0 && (
        <Card className="shadow-none">
          <CardHeader className="p-5 pb-3">
            <p className="eyebrow">Quick add</p>
            <CardTitle className="text-base font-semibold tracking-tight">Popular activities</CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {availablePresets.map((preset, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => addPresetActivity(preset)}
                  className="group flex items-center gap-2.5 rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-accent hover:border-muted-foreground/30 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ActivityIcon name={preset.name} format={preset.format} type={preset.type} size="sm" className="h-7 w-7" />
                  <span className="truncate">{preset.name}</span>
                  <Plus className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Activities List */}
      <div className="space-y-3">
        {activities.length === 0 ? (
          <div className="surface flex flex-col items-center justify-center px-6 py-12 text-center">
            <Trophy className="mb-3 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium">No activities added yet</p>
            <p className="text-sm text-muted-foreground">Add some activities to get started!</p>
          </div>
        ) : (
          activities.map(activity => (
            <div
              key={activity.id}
              className="surface flex flex-col gap-3 p-4 transition-colors hover:border-muted-foreground/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <ActivityIcon name={activity.name} format={activity.format} type={activity.type} />
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold tracking-tight">{activity.name}</h3>
                    {activity.completed && (
                      <Badge variant="outline" className="border-success/25 bg-success/10 text-success">
                        <Check className="h-3 w-3 mr-1" />
                        Done
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">
                      {activity.type === 'team' ? 'Team' : 'Individual'}
                    </Badge>
                    {activity.format && activity.format !== 'score' && (
                      <Badge variant="outline">{formatLabel(activity.format)}</Badge>
                    )}
                    {activity.unit && (
                      <Badge variant="outline">Unit: {activity.unit}</Badge>
                    )}
                  </div>
                  {activity.completed && activity.winner && (
                    <p className="flex items-center gap-1.5 text-sm">
                      <Crown className="h-4 w-4 text-primary" />
                      <span className="text-muted-foreground">Winner</span>
                      <span className="font-medium text-primary">{activity.winner}</span>
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 gap-2 sm:ml-4">
                {activity.completed && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => replayRecap(activity.id)}
                    disabled={replaying === activity.id}
                    className="flex-1 sm:flex-none"
                    data-testid="replay-recap"
                  >
                    {replaying === activity.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Clapperboard className="mr-1.5 h-3.5 w-3.5" />}
                    Replay recap
                  </Button>
                )}
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => setSelectedActivity(activity)}
                  className="flex-1 sm:flex-none"
                >
                  <Edit className="h-3.5 w-3.5 mr-1.5" />
                  {activity.format === 'trivia' && !activity.completed ? 'Play Trivia' : activity.completed ? 'Edit Scores' : 'Enter Scores'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSettingsFor(activity)}
                  className="text-muted-foreground"
                  aria-label={`${activity.name} settings`}
                  title="Rename or change scoring"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </Button>
                <Button 
                  variant="ghost" 
                  size="sm"
                  onClick={() => setDeletingActivity(activity)}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={`Delete ${activity.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Score Entry Modal */}
      {selectedActivity && (
        <ScoreEntry
          activity={selectedActivity}
          competitionId={competitionId}
          competitionCode={competitionCode}
          onClose={() => setSelectedActivity(null)}
          onScoresUpdated={loadActivities}
        />
      )}

      {settingsFor && (
        <ActivitySettingsDialog activity={settingsFor} onClose={() => setSettingsFor(null)} onSaved={loadActivities} />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deletingActivity} onOpenChange={() => setDeletingActivity(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <AlertTriangle className="h-4 w-4 text-destructive mr-2" />
              Delete Activity?
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{deletingActivity?.name}"? This will:
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>Remove all scores for this activity</li>
                <li>Subtract earned points from team totals</li>
                <li>Permanently delete the activity</li>
              </ul>
              <span className="font-medium text-destructive mt-2 block">This action cannot be undone.</span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button 
              variant="outline" 
              onClick={() => setDeletingActivity(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button 
              variant="destructive" 
              onClick={() => deletingActivity && deleteActivity(deletingActivity)}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Yes, Delete Activity"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Activities;
