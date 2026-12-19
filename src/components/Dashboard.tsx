import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy, Users, User, Target, Star, Crown } from "lucide-react";
import { ActivityIcon } from "./ActivityIcon";
import { supabase } from "@/integrations/supabase/client";
import AiTake from "@/components/AiTake";
import TopPerformers from "@/components/TopPerformers";
import { Avatar } from "@/components/avatar/Avatar";
import { registerTeamColors } from "@/components/avatar/traits";
import type { Json } from "@/integrations/supabase/types";

interface Team {
  id: string;
  name: string;
  captain: string;
  total_score: number;
}

interface Activity {
  id: string;
  name: string;
  type: string;
  format?: string | null;
  completed: boolean;
  winner?: string;
}

interface Participant {
  id: string;
  name: string;
  team_id: string;
  avatar: Json | null;
}

interface ActivityScore {
  activity_id: string;
  team_id: string;
  team_name: string;
  points_earned: number;
}

const Dashboard = ({ competitionCode, competitionId }: { competitionCode: string, competitionId: string }) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [activityScores, setActivityScores] = useState<ActivityScore[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [competitionId]);

  const loadDashboardData = async () => {
    try {
      // Load teams
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('*')
        .eq('competition_id', competitionId)
        .order('total_score', { ascending: false });

      if (teamsError) throw teamsError;
      registerTeamColors((teamsData || []).map(t => t.id));
      setTeams(teamsData || []);

      // Load activities
      const { data: activitiesData, error: activitiesError } = await supabase
        .from('activities')
        .select('*')
        .eq('competition_id', competitionId);

      if (activitiesError) throw activitiesError;
      setActivities(activitiesData || []);

      // Load participants (get unique count, not duplicating captains)
      if (teamsData && teamsData.length > 0) {
        const { data: participantsData, error: participantsError } = await supabase
          .from('participants')
          .select('*')
          .in('team_id', teamsData.map(t => t.id));

        if (participantsError) throw participantsError;
        setParticipants(participantsData || []);
      }

      // Load activity scores for completed activities
      if (activitiesData && activitiesData.length > 0 && teamsData && teamsData.length > 0) {
        const completedActivityIds = activitiesData.filter(a => a.completed).map(a => a.id);
        
        if (completedActivityIds.length > 0) {
          const { data: scoresData, error: scoresError } = await supabase
            .from('scores')
            .select('activity_id, team_id, points_earned')
            .in('activity_id', completedActivityIds)
            .eq('score_type', 'team')
            .not('team_id', 'is', null);

          if (scoresError) throw scoresError;

          // Map scores with team names
          const scoresWithTeamNames: ActivityScore[] = (scoresData || []).map(score => {
            const team = teamsData.find(t => t.id === score.team_id);
            return {
              activity_id: score.activity_id,
              team_id: score.team_id!,
              team_name: team?.name || 'Unknown Team',
              points_earned: score.points_earned
            };
          });

          setActivityScores(scoresWithTeamNames);
        }
      }

    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getActivityScoreDisplay = (activityId: string) => {
    const scores = activityScores.filter(score => score.activity_id === activityId);
    if (scores.length === 0) return null;

    return scores.map(score => (
      <Badge 
        key={score.team_id} 
        variant="outline" 
        className={`tabular font-mono ${score.points_earned > 0 ? 'border-success/25 bg-success/10 text-success' : score.points_earned < 0 ? 'border-destructive/25 bg-destructive/10 text-destructive' : ''}`}
      >
        {score.team_name}: {score.points_earned > 0 ? '+' : ''}{score.points_earned}
      </Badge>
    ));
  };

  const getTeamMembers = (teamId: string) => {
    return participants.filter(p => p.team_id === teamId);
  };

  const completedActivities = activities.filter(a => a.completed).length;
  const totalActivities = activities.length;

  if (loading) {
    return <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">Loading dashboard...</div>;
  }

  const stats = [
    { label: 'teams', value: teams.length, tone: 'red' },
    { label: 'players', value: participants.length, tone: 'blue' },
    { label: 'activities', value: totalActivities, tone: 'yellow' },
    { label: 'done', value: completedActivities, tone: 'green', suffix: totalActivities > 0 ? `/${totalActivities}` : undefined },
  ];

  // Changes whenever a result lands, so the commentary refreshes with the board.
  const takeKey = `${teams.map(t => `${t.id}:${t.total_score}`).join('|')}#${completedActivities}#${activityScores.length}`;

  return (
    <div className="space-y-6">
      <AiTake competitionId={competitionId} refreshKey={takeKey} />

      {/* Stats Tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(stat => (
          <div key={stat.label} className="stat-tile" data-tone={stat.tone}>
            <span className="stat-tile-value tabular">
              {stat.value}
              {stat.suffix && <span className="stat-tile-suffix">{stat.suffix}</span>}
            </span>
            <span className="stat-tile-label">{stat.label}</span>
          </div>
        ))}
      </div>

      {/* Leaderboard: scoreboard bars straight on the page, the leader in the loud colour */}
      <section className="space-y-3">
        <h2 className="section-title">Standings</h2>
        {teams.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">No teams yet. Draft some on the Draft tab.</p>
        ) : (
          <ol className="space-y-2.5">
            {teams.map((team, index) => {
              const teamMembers = getTeamMembers(team.id);
              const captain = teamMembers.find(m => m.name === team.captain);
              const others = teamMembers.filter(m => m.name !== team.captain);
              return (
                <li key={team.id} className="score-row" data-leader={index === 0 || undefined}>
                  <span className="score-row-rank tabular">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="score-row-name">
                      {team.name}
                      {index === 0 && <Crown className="score-row-crown" aria-label="Leading" />}
                    </h3>
                    {teamMembers.length > 0 && (
                      <p className="score-row-players flex items-center gap-2">
                        <span className="flex shrink-0 -space-x-1.5" aria-hidden>
                          {[...(captain ? [captain] : []), ...others].map(m => (
                            <Avatar key={m.id} traits={m.avatar} name={m.name} colorKey={team.id} size={22} decorative />
                          ))}
                        </span>
                        <span className="min-w-0 truncate">
                        {captain && <span className="font-bold">{captain.name}</span>}
                        {captain && others.length > 0 && ', '}
                        {others.map(m => m.name).join(', ')}
                        </span>
                      </p>
                    )}
                  </div>
                  <span className="score-row-score tabular">
                    {team.total_score}
                    <span className="score-row-unit">pts</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <TopPerformers competitionId={competitionId} />

      {/* Activities Progress */}
      <Card className="shadow-none">
        <CardHeader className="p-5 pb-3">
          <CardTitle className="text-lg font-semibold tracking-tight">Activities</CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          {activities.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No activities added yet</p>
          ) : (
            <div className="divide-y divide-border">
              {activities.map(activity => (
                <div key={activity.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <ActivityIcon name={activity.name} format={activity.format} type={activity.type} size="sm" className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{activity.name}</span>
                      {activity.completed ? (
                        <Badge variant="outline" className="shrink-0 border-success/25 bg-success/10 text-success">
                          Completed
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="shrink-0">Pending</Badge>
                      )}
                    </div>
                    {activity.completed && (activity.winner || activityScores.some(s => s.activity_id === activity.id)) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {activity.winner && (
                          <span className="mr-1 flex items-center gap-1 text-sm font-medium text-primary">
                            <Crown className="h-3.5 w-3.5" />
                            {activity.winner}
                          </span>
                        )}
                        {getActivityScoreDisplay(activity.id)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Dashboard;
