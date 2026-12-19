import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Crown, Coins, Sparkles, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import confetti from 'canvas-confetti';

interface Participant {
  id: string;
  name: string;
  team_id?: string;
}

interface Team {
  id: string;
  name: string;
  captain: string;
  participants: Participant[];
}

interface PostgreSQLError extends Error {
  code?: string;
  message: string;
}

const TeamDraft = ({ competitionCode, competitionId }: { competitionCode: string, competitionId: string }) => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [newParticipantName, setNewParticipantName] = useState('');
  const [teams, setTeams] = useState<Team[]>([]);
  const [draftActive, setDraftActive] = useState(false);
  const [currentPick, setCurrentPick] = useState<string>('');
  const [coinFlipVisible, setCoinFlipVisible] = useState(false);
  const [coinFlipping, setCoinFlipping] = useState(false);
  const [coinResult, setCoinResult] = useState<string>('');
  const [showConfetti, setShowConfetti] = useState(false);
  const [draftComplete, setDraftComplete] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editMode, setEditMode] = useState(false);
  
  // New state for team heads/tails selection
  const [teamSelectionPhase, setTeamSelectionPhase] = useState(true);
  const [headsTeamId, setHeadsTeamId] = useState<string>('');
  const [tailsTeamId, setTailsTeamId] = useState<string>('');

  useEffect(() => {
    loadData();
  }, [competitionId]);

  const loadData = async () => {
    try {
      // Load teams
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select(`
          *,
          participants (*)
        `)
        .eq('competition_id', competitionId);

      if (teamsError) throw teamsError;

      const formattedTeams = teamsData.map(team => ({
        id: team.id,
        name: team.name,
        captain: team.captain,
        participants: team.participants || []
      }));

      setTeams(formattedTeams);

      // Load unassigned participants (those not in any team yet)
      const assignedParticipantIds = formattedTeams.flatMap(team => 
        team.participants.map(p => p.id)
      );

      // For now, we'll track unassigned participants in localStorage
      // In a full implementation, you might want a separate table for this
      const unassignedParticipants = JSON.parse(localStorage.getItem(`unassigned_participants_${competitionCode}`) || '[]');
      setParticipants(unassignedParticipants);

      // Check draft status from localStorage
      const draftStatus = JSON.parse(localStorage.getItem(`draft_status_${competitionCode}`) || '{}');
      
      // Auto-detect if draft is complete based on actual data
      const hasTeamsWithParticipants = formattedTeams.length === 2 && formattedTeams.every(team => team.participants.length > 1); // captain + drafted players
      const noUnassignedParticipants = unassignedParticipants.length === 0;
      const isDraftComplete = hasTeamsWithParticipants && noUnassignedParticipants;
      
      setDraftActive(isDraftComplete ? false : (draftStatus.active || false));
      setCurrentPick(isDraftComplete ? '' : (draftStatus.currentPick || ''));
      setDraftComplete(isDraftComplete || draftStatus.complete || false);
      
      // Update localStorage if we detected completion
      if (isDraftComplete && !draftStatus.complete) {
        localStorage.setItem(`draft_status_${competitionCode}`, JSON.stringify({
          active: false,
          currentPick: '',
          complete: true
        }));
      }

    } catch (error) {
      console.error('Error loading draft data:', error);
      toast({
        title: "Error",
        description: "Failed to load draft data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const addParticipant = () => {
    if (!newParticipantName.trim()) return;
    
    const newParticipant: Participant = {
      id: Date.now().toString(),
      name: newParticipantName.trim(),
    };
    
    const updatedParticipants = [...participants, newParticipant];
    setParticipants(updatedParticipants);
    setNewParticipantName('');
    
    // Save to localStorage for now
    localStorage.setItem(`unassigned_participants_${competitionCode}`, JSON.stringify(updatedParticipants));
  };

  const makeCaptain = async (participantId: string) => {
    if (teams.length >= 2) return;
    
    const participant = participants.find(p => p.id === participantId);
    if (!participant) return;

    try {
      const { data: teamData, error } = await supabase
        .from('teams')
        .insert([
          {
            competition_id: competitionId,
            name: `Team ${participant.name}`,
            captain: participant.name
          }
        ])
        .select()
        .single();

      if (error) throw error;

      // Add the captain as a participant in the team
      const { error: participantError } = await supabase
        .from('participants')
        .insert([
          {
            team_id: teamData.id,
            name: participant.name
          }
        ]);

      if (participantError) throw participantError;

      const newTeam: Team = {
        id: teamData.id,
        name: teamData.name,
        captain: teamData.captain,
        participants: [{ id: 'captain', name: participant.name, team_id: teamData.id }]
      };

      const updatedTeams = [...teams, newTeam];
      const updatedParticipants = participants.filter(p => p.id !== participantId);

      setTeams(updatedTeams);
      setParticipants(updatedParticipants);
      
      // Update localStorage
      localStorage.setItem(`unassigned_participants_${competitionCode}`, JSON.stringify(updatedParticipants));

      toast({
        title: "Captain Selected",
        description: `${participant.name} is now captain of ${newTeam.name}`,
      });
    } catch (error) {
      console.error('Error creating team:', error);
      toast({
        title: "Error",
        description: "Failed to create team",
        variant: "destructive",
      });
    }
  };

  const startDraft = () => {
    if (teams.length !== 2) return;
    setTeamSelectionPhase(true);
    setHeadsTeamId('');
    setTailsTeamId('');
    setCoinFlipVisible(true);
  };

  const closeCoinFlip = () => {
    setCoinFlipVisible(false);
    setTeamSelectionPhase(true);
    setHeadsTeamId('');
    setTailsTeamId('');
    setCoinFlipping(false);
    setCoinResult('');
    setShowConfetti(false);
  };

  const selectHeadsTails = (teamId: string, choice: 'heads' | 'tails') => {
    const otherTeamId = teams.find(t => t.id !== teamId)?.id || '';
    
    if (choice === 'heads') {
      setHeadsTeamId(teamId);
      setTailsTeamId(otherTeamId);
    } else {
      setTailsTeamId(teamId);
      setHeadsTeamId(otherTeamId);
    }
  };

  const proceedToFlip = () => {
    setTeamSelectionPhase(false);
  };

  const flipCoin = () => {
    setCoinFlipping(true);
    
    setTimeout(() => {
      const isHeads = Math.random() > 0.5;
      const winnerTeamId = isHeads ? headsTeamId : tailsTeamId;
      const winner = teams.find(t => t.id === winnerTeamId);
      
      if (winner) {
        setCoinResult(`${isHeads ? 'Heads' : 'Tails'}! ${winner.name} picks first!`);
        setCurrentPick(winner.id);
        setShowConfetti(true);
        
        // Trigger spectacular confetti effect
        const duration = 3000;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

        function randomInRange(min: number, max: number) {
          return Math.random() * (max - min) + min;
        }

        const interval = setInterval(function() {
          const timeLeft = animationEnd - Date.now();

          if (timeLeft <= 0) {
            return clearInterval(interval);
          }

          const particleCount = 50 * (timeLeft / duration);
          
          // Since particles fall down, start a bit higher than random
          confetti(Object.assign({}, defaults, { 
            particleCount,
            origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 }
          }));
          confetti(Object.assign({}, defaults, { 
            particleCount,
            origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 }
          }));
        }, 250);
      }
      
      setCoinFlipping(false);
      
      setTimeout(() => {
        setCoinFlipVisible(false);
        setDraftActive(true);
        setShowConfetti(false);
        
        // Save draft status
        localStorage.setItem(`draft_status_${competitionCode}`, JSON.stringify({
          active: true,
          currentPick: winnerTeamId,
          complete: false
        }));
      }, 3000);
    }, 2000);
  };

  const draftPlayer = async (participantId: string, teamId: string) => {
    if (!draftActive || currentPick !== teamId) return;
    
    const participant = participants.find(p => p.id === participantId);
    if (!participant) return;

    try {
      // Add participant to team in database
      const { error } = await supabase
        .from('participants')
        .insert([
          {
            team_id: teamId,
            name: participant.name
          }
        ]);

      if (error) throw error;

      // Update local state
      const updatedTeams = teams.map(team => 
        team.id === teamId 
          ? { ...team, participants: [...team.participants, { ...participant, team_id: teamId }] }
          : team
      );

      const updatedParticipants = participants.filter(p => p.id !== participantId);
      
      // Switch to next team
      const nextTeam = teams.find(t => t.id !== teamId);
      const nextPick = updatedParticipants.length > 0 ? nextTeam?.id || '' : '';
      
      setTeams(updatedTeams);
      setParticipants(updatedParticipants);
      setCurrentPick(nextPick);
      
      if (updatedParticipants.length === 0) {
        setDraftActive(false);
        setDraftComplete(true);
        
        // Trigger draft completion confetti celebration
        const duration = 4000;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

        function randomInRange(min: number, max: number) {
          return Math.random() * (max - min) + min;
        }

        // More intense confetti for draft completion
        const interval = setInterval(function() {
          const timeLeft = animationEnd - Date.now();

          if (timeLeft <= 0) {
            return clearInterval(interval);
          }

          const particleCount = 100 * (timeLeft / duration);
          
          // Multiple bursts from different positions
          confetti(Object.assign({}, defaults, { 
            particleCount,
            origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
            colors: ['#FFD700', '#FFA500', '#FF6347', '#32CD32', '#4169E1']
          }));
          confetti(Object.assign({}, defaults, { 
            particleCount,
            origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
            colors: ['#FFD700', '#FFA500', '#FF6347', '#32CD32', '#4169E1']
          }));
          confetti(Object.assign({}, defaults, { 
            particleCount: particleCount * 0.7,
            origin: { x: 0.5, y: Math.random() - 0.1 },
            colors: ['#FFD700', '#FFA500', '#FF6347', '#32CD32', '#4169E1']
          }));
        }, 250);
        
        toast({
          title: "Draft Complete!",
          description: "All players have been drafted to teams",
        });
      }
      
      // Update localStorage
      localStorage.setItem(`unassigned_participants_${competitionCode}`, JSON.stringify(updatedParticipants));
      localStorage.setItem(`draft_status_${competitionCode}`, JSON.stringify({
        active: updatedParticipants.length > 0,
        currentPick: nextPick,
        complete: updatedParticipants.length === 0
      }));

    } catch (error) {
      console.error('Error drafting player:', error);
      
      // Handle duplicate participant constraint violation
      const pgError = error as PostgreSQLError;
      if (pgError?.code === '23505' && pgError?.message?.includes('unique_participant_per_team')) {
        toast({
          title: "Player Already on Team",
          description: `${participant.name} is already on this team`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description: "Failed to draft player",
          variant: "destructive",
        });
      }
    }
  };

  const removeParticipant = async (participantId: string, participantName: string) => {
    // Don't allow removing captains
    const isCaptain = teams.some(team => team.captain === participantName);
    if (isCaptain) {
      toast({
        title: "Cannot Remove Captain",
        description: "Team captains cannot be removed",
        variant: "destructive",
      });
      return;
    }

    try {
      // Remove from database
      const { error } = await supabase
        .from('participants')
        .delete()
        .eq('id', participantId);

      if (error) throw error;

      // Update local state
      const updatedTeams = teams.map(team => ({
        ...team,
        participants: team.participants.filter(p => p.id !== participantId)
      }));

      setTeams(updatedTeams);

      toast({
        title: "Participant Removed",
        description: `${participantName} has been removed from the team`,
      });
    } catch (error) {
      console.error('Error removing participant:', error);
      toast({
        title: "Error",
        description: "Failed to remove participant",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
        Loading draft...
      </div>
    );
  }

  const currentPickTeam = teams.find(t => t.id === currentPick);
  const coinFace = coinResult ? (coinResult.startsWith('Heads') ? 'H' : 'T') : '?';

  return (
    <div className="space-y-6">
      {/* Coin Flip Modal */}
      <Dialog open={coinFlipVisible} onOpenChange={(open) => !open && closeCoinFlip()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <p className="eyebrow text-center">First pick</p>
            <DialogTitle className="text-center text-xl font-semibold tracking-tight">
              {teamSelectionPhase ? "Choose heads or tails" : "Coin flip"}
            </DialogTitle>
            <DialogDescription className="text-center text-sm text-muted-foreground">
              {teamSelectionPhase
                ? "Each team picks a side, then we flip."
                : `${teams.find(t => t.id === headsTeamId)?.name} = Heads · ${teams.find(t => t.id === tailsTeamId)?.name} = Tails`
              }
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-5 py-4">
            {teamSelectionPhase && (
              <>
                <div className="w-full space-y-2">
                  {teams.map(team => {
                    const teamChoice = headsTeamId === team.id ? 'heads' : tailsTeamId === team.id ? 'tails' : null;
                    return (
                      <div
                        key={team.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Crown className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate text-sm font-medium">{team.name}</span>
                          {teamChoice && (
                            <Badge variant="secondary">
                              {teamChoice.charAt(0).toUpperCase() + teamChoice.slice(1)}
                            </Badge>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button
                            variant={headsTeamId === team.id ? "default" : "outline"}
                            size="sm"
                            onClick={() => selectHeadsTails(team.id, 'heads')}
                            disabled={headsTeamId && headsTeamId !== team.id}
                          >
                            Heads
                          </Button>
                          <Button
                            variant={tailsTeamId === team.id ? "default" : "outline"}
                            size="sm"
                            onClick={() => selectHeadsTails(team.id, 'tails')}
                            disabled={tailsTeamId && tailsTeamId !== team.id}
                          >
                            Tails
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {headsTeamId && tailsTeamId && (
                  <div className="w-full space-y-3 text-center">
                    <p className="text-sm text-muted-foreground">
                      {teams.find(t => t.id === headsTeamId)?.name} chose Heads, {teams.find(t => t.id === tailsTeamId)?.name} chose Tails
                    </p>
                    <Button onClick={proceedToFlip} size="lg" className="w-full sm:w-auto">
                      <Coins className="mr-2 h-4 w-4" />
                      Ready to flip
                    </Button>
                  </div>
                )}
              </>
            )}

            {!teamSelectionPhase && (
              <div
                className={`flex h-32 w-32 items-center justify-center rounded-full border-2 bg-card ${
                  coinResult ? 'border-primary/40' : 'border-border'
                } ${coinFlipping ? 'animate-spin' : ''}`}
              >
                <span
                  className={`font-mono text-5xl font-semibold tabular ${
                    coinResult ? 'text-primary' : 'text-muted-foreground'
                  }`}
                >
                  {coinFace}
                </span>
              </div>
            )}

            {!teamSelectionPhase && !coinFlipping && !coinResult && (
              <Button onClick={flipCoin} size="lg" className="w-full sm:w-auto">
                <Coins className="mr-2 h-4 w-4" />
                Flip coin
              </Button>
            )}

            {coinFlipping && (
              <p className="eyebrow text-center">Flipping…</p>
            )}

            {coinResult && (
              <div className="space-y-2 text-center">
                <p className="text-lg font-semibold tracking-tight text-foreground">{coinResult}</p>
                {showConfetti && <Sparkles className="mx-auto h-4 w-4 animate-pulse text-primary" />}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Draft Complete Summary */}
      {draftComplete && (
        <Card className="shadow-none">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Draft</p>
                <CardTitle className="mt-1 flex items-center gap-2 text-lg font-semibold tracking-tight">
                  <Crown className="h-4 w-4 text-primary" />
                  Draft complete
                </CardTitle>
              </div>
              <Button
                variant={editMode ? "default" : "outline"}
                size="sm"
                onClick={() => setEditMode(!editMode)}
              >
                {editMode ? "Done" : "Edit teams"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <div className="grid gap-4 md:grid-cols-2">
              {teams.map(team => (
                <div key={team.id} className="rounded-xl border border-border bg-surface-2">
                  <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold tracking-tight">{team.name}</h3>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Crown className="h-3 w-3" />
                        {team.captain}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs tabular text-muted-foreground">
                      {team.participants.length} players
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 p-4">
                    {team.participants
                      .filter(member => member.name !== team.captain) // Don't show captain twice
                      .filter((member, index, arr) =>
                        arr.findIndex(m => m.name === member.name) === index // Remove duplicates by name
                      )
                      .map(member => (
                        <div
                          key={member.id}
                          className="flex items-center gap-1 rounded-md border border-border bg-card py-1 pl-2.5 pr-1 text-sm"
                        >
                          <span className={editMode ? '' : 'pr-1.5'}>{member.name}</span>
                          {editMode && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 w-6 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => removeParticipant(member.id, member.name)}
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Draft Status */}
      {draftActive && !draftComplete && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-destructive" />
            </span>
            <span className="eyebrow text-destructive">Draft live</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
            <span className="truncate">{currentPickTeam?.name}</span>
            <span className="text-primary/70">on the clock</span>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-4">
        {/* Left Sidebar - Participants (only show if draft not complete) */}
        {!draftComplete && (
          <div className="lg:col-span-1">
            <Card className="shadow-none">
              <CardHeader className="p-5 pb-3">
                <p className="eyebrow">Player pool</p>
                <CardTitle className="mt-1 flex items-center justify-between text-lg font-semibold tracking-tight">
                  Participants
                  <span className="font-mono text-xs font-normal tabular text-muted-foreground">
                    {participants.length}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 p-5 pt-0">
                <div className="flex gap-2">
                  <Input
                    placeholder="Add participant"
                    value={newParticipantName}
                    onChange={(e) => setNewParticipantName(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addParticipant()}
                  />
                  <Button onClick={addParticipant} size="sm" className="h-10 w-10 shrink-0 p-0">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                {!draftActive && teams.length < 2 && participants.length > 0 && (
                  <p className="text-xs text-muted-foreground">Tap a player to make them captain.</p>
                )}

                <div className="flex flex-wrap gap-2">
                  {participants.map(participant => {
                    const canCaptain = !draftActive && teams.length < 2;
                    return (
                      <div
                        key={participant.id}
                        className={`inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-sm font-medium transition-colors ${
                          canCaptain
                            ? 'cursor-pointer hover:border-muted-foreground/30 hover:bg-accent'
                            : draftActive
                              ? 'cursor-default'
                              : ''
                        }`}
                        onClick={() => {
                          if (!draftActive && teams.length < 2) {
                            makeCaptain(participant.id);
                          }
                        }}
                      >
                        {canCaptain && <Crown className="h-3 w-3 text-muted-foreground" />}
                        {participant.name}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Main Area - Teams (only show when draft not complete) */}
        {!draftComplete && (
          <div className="lg:col-span-3">
            <div className="grid gap-4 md:grid-cols-2">
              {teams.map(team => {
                const onTheClock = draftActive && currentPick === team.id;
                return (
                  <Card
                    key={team.id}
                    className={`shadow-none transition-colors ${
                      onTheClock ? 'border-primary/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-border p-5 pb-4">
                      <div className="min-w-0">
                        <CardTitle className="truncate text-lg font-semibold tracking-tight">
                          {team.name}
                        </CardTitle>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Crown className="h-3 w-3" />
                          Captain: {team.captain}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="font-mono text-xs tabular text-muted-foreground">
                          {team.participants.length} players
                        </span>
                        {onTheClock && (
                          <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                            Picking
                          </span>
                        )}
                      </div>
                    </div>
                    <CardContent className="p-5 pt-4">
                      <div className="divide-y divide-border">
                        {team.participants
                          .filter(member => member.name !== team.captain) // Don't show captain twice
                          .map((member, i) => (
                            <div key={member.id} className="flex items-center gap-3 py-2 text-sm">
                              <span className="w-5 font-mono text-xs tabular text-muted-foreground">
                                {String(i + 1).padStart(2, '0')}
                              </span>
                              <span className="font-medium">{member.name}</span>
                            </div>
                          ))}
                        {team.participants.filter(member => member.name !== team.captain).length === 0 && (
                          <p className="py-2 text-sm text-muted-foreground">No picks yet</p>
                        )}
                      </div>

                      {onTheClock && participants.length > 0 && (
                        <div className="mt-4 rounded-lg border border-dashed border-primary/30 bg-primary/5 p-3">
                          <p className="eyebrow mb-2 text-primary">Make your pick</p>
                          <div className="flex flex-wrap gap-2">
                            {participants.map(participant => (
                              <Button
                                key={participant.id}
                                variant="outline"
                                size="sm"
                                className="h-8"
                                onClick={() => draftPlayer(participant.id, team.id)}
                              >
                                {participant.name}
                              </Button>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}

              {teams.length < 2 && (
                <Card className="border-dashed shadow-none">
                  <CardContent className="flex flex-col items-center justify-center gap-2 p-8 text-center">
                    <Crown className="h-6 w-6 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Select captains from the player pool</p>
                  </CardContent>
                </Card>
              )}
            </div>

            {teams.length === 2 && !draftActive && !draftComplete && (
              <div className="mt-8 flex justify-center">
                <Button
                  onClick={startDraft}
                  size="lg"
                  className="h-12 w-full px-8 text-base font-semibold sm:w-auto"
                >
                  <Coins className="mr-2 h-4 w-4" />
                  Start draft
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamDraft;
