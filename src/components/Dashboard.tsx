import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy, Users, User, Target, Star, Crown } from "lucide-react";
import { ActivityIcon } from "./ActivityIcon";
import { supabase } from "@/integrations/supabase/client";
import AiTake from "@/components/AiTake";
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
    { label: 'Teams', value: teams.length, icon: Users },
    { label: 'Participants', value: participants.length, icon: Star },
    { label: 'Activities', value: totalActivities, icon: Target },
    { label: 'Completed', value: completedActivities, icon: Trophy, suffix: totalActivities > 0 ? `/${totalActivities}` : undefined },
  ];

  // Changes whenever a result lands, so the commentary refreshes with the board.
  const takeKey = `${teams.map(t => `${t.id}:${t.total_score}`).join('|')}#${completedActivities}#${activityScores.length}`;

  return (
    <div className="space-y-6">
      <AiTake competitionId={competitionId} refreshKey={takeKey} />

      {/* Stats Tiles */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(stat => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="surface p-4">
              <div className="flex items-center justify-between">
                <p className="eyebrow">{stat.label}</p>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight tabular">
                {stat.value}
                {stat.suffix && <span className="text-lg text-muted-foreground">{stat.suffix}</span>}
              </p>
            </div>
          );
        })}
      </div>

      {/* Leaderboard */}
      <Card className="shadow-none">
        <CardHeader className="p-5 pb-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Live standings</p>
              <CardTitle className="mt-1 text-lg font-semibold tracking-tight">Team Leaderboard</CardTitle>
            </div>
            <Trophy className="h-4 w-4 text-muted-foreground" />
          </div>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          {teams.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No teams registered yet</p>
          ) : (
            <div className="space-y-2">
              {teams.map((team, index) => {
                const teamMembers = getTeamMembers(team.id);
                const isLeader = index === 0;
                return (
                  <div
                    key={team.id}
                    className={`relative flex items-center gap-4 overflow-hidden rounded-lg border px-4 py-3 transition-colors ${
                      isLeader
                        ? 'border-primary/25 bg-primary/10'
                        : 'border-border bg-surface-2 hover:border-muted-foreground/30'
                    }`}
                  >
                    {isLeader && <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" aria-hidden />}
                    <span
                      className={`w-6 shrink-0 font-mono text-sm tabular ${isLeader ? 'text-primary' : 'text-muted-foreground'}`}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate font-semibold tracking-tight">{team.name}</h3>
                        {isLeader && <Crown className="h-4 w-4 shrink-0 text-primary" />}
                      </div>
                      {teamMembers.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {teamMembers.map(member => (
                            <Badge 
                              key={member.id}
                              variant={member.name === team.captain ? "outline" : "secondary"}
                              className={`gap-1 py-0.5 pl-0.5 text-xs font-normal ${member.name === team.captain ? "border-gold/30 bg-gold/15 text-gold" : ""}`}
                            >
                              <Avatar traits={member.avatar} name={member.name} colorKey={team.id} size={20} decorative />
                              {member.name === team.captain && <Crown className="h-3 w-3" />}
                              {member.name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-2xl font-semibold tracking-tight tabular sm:text-3xl ${isLeader ? 'text-primary' : 'text-foreground'}`}>
                        {team.total_score}
                      </p>
                      <p className="eyebrow">pts</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Activities Progress */}
      <Card className="shadow-none">
        <CardHeader className="p-5 pb-3">
          <p className="eyebrow">Progress</p>
          <CardTitle className="mt-1 text-lg font-semibold tracking-tight">Activities</CardTitle>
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
