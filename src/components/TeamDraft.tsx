import React, { useState, useEffect, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { AnswerShape } from "@/components/trivia/AnswerShape";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Crown, Coins, MoreHorizontal, Pencil, Trash2, ArrowRightLeft, Check, UserMinus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import confetti from 'canvas-confetti';
import type { Json } from "@/integrations/supabase/types";
import { Avatar } from "@/components/avatar/Avatar";
import { registerTeamColors } from "@/components/avatar/traits";

interface Participant {
  id: string;
  name: string;
  team_id?: string;
  avatar?: Json | null;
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
  // Inline rename: which item is being renamed, and the text so far
  const [renaming, setRenaming] = useState<{ kind: 'team' | 'player' | 'pool'; id: string; teamId?: string; value: string } | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<{ member: Participant; teamId: string } | null>(null);
  const [lateAddNames, setLateAddNames] = useState<Record<string, string>>({});
  const renameCommitted = useRef(false);
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Focus and select the rename box once any menu that opened it has finished closing
  useEffect(() => {
    if (!renaming) return;
    const timer = setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 50);
    return () => clearTimeout(timer);
  }, [renaming?.kind, renaming?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  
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

      registerTeamColors(formattedTeams.map(t => t.id));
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
    if (nameTaken(newParticipantName)) {
      toast({ title: "Name already taken", description: `There's already a player called ${newParticipantName.trim()}`, variant: "destructive" });
      return;
    }
    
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
      const { data: captainRow, error: participantError } = await supabase
        .from('participants')
        .insert([
          {
            team_id: teamData.id,
            name: participant.name
          }
        ])
        .select()
        .single();

      if (participantError) throw participantError;

      const newTeam: Team = {
        id: teamData.id,
        name: teamData.name,
        captain: teamData.captain,
        participants: [{ id: captainRow.id, name: participant.name, team_id: teamData.id }]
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

  // ---------- Team management ----------

  const fail = (title: string, description: string) =>
    toast({ title, description, variant: "destructive" });

  // Names identify captains and players across the app, so keep them unique (case-insensitive)
  function nameTaken(name: string, exceptId?: string) {
    const target = name.trim().toLowerCase();
    return [...participants, ...teams.flatMap(t => t.participants)]
      .some(p => p.id !== exceptId && p.name.trim().toLowerCase() === target);
  }

  const savePool = (updated: Participant[]) => {
    setParticipants(updated);
    localStorage.setItem(`unassigned_participants_${competitionCode}`, JSON.stringify(updated));
  };

  const recalculateTeamTotals = async () => {
    for (const team of teams) {
      const { data } = await supabase.from('scores').select('points_earned').eq('team_id', team.id);
      const total = (data || []).reduce((sum, s) => sum + s.points_earned, 0);
      await supabase.from('teams').update({ total_score: total }).eq('id', team.id);
    }
  };

  // Activity winners are stored by team name, so carry them over on a rename
  const renameTeamEverywhere = async (teamId: string, oldName: string, newName: string) => {
    const { error } = await supabase.from('teams').update({ name: newName }).eq('id', teamId);
    if (error) throw error;
    await supabase
      .from('activities')
      .update({ winner: newName })
      .eq('competition_id', competitionId)
      .eq('winner', oldName);
  };

  const renameTeam = async (teamId: string, newName: string) => {
    const team = teams.find(t => t.id === teamId);
    const name = newName.trim();
    if (!team || !name || name === team.name) return;
    if (teams.some(t => t.id !== teamId && t.name.trim().toLowerCase() === name.toLowerCase())) {
      fail("Name already taken", "The other team already has that name");
      return;
    }
    try {
      await renameTeamEverywhere(teamId, team.name, name);
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, name } : t));
    } catch (error) {
      console.error('Error renaming team:', error);
      fail("Error", "Failed to rename team");
    }
  };

  const renamePlayer = async (teamId: string, memberId: string, newName: string) => {
    const team = teams.find(t => t.id === teamId);
    const member = team?.participants.find(p => p.id === memberId);
    const name = newName.trim();
    if (!team || !member || !name || name === member.name) return;
    if (nameTaken(name, memberId)) {
      fail("Name already taken", `There's already a player called ${name}`);
      return;
    }
    try {
      const { error } = await supabase.from('participants').update({ name }).eq('id', memberId);
      if (error) throw error;
      const wasCaptain = team.captain === member.name;
      if (wasCaptain) {
        const { error: teamError } = await supabase.from('teams').update({ captain: name }).eq('id', teamId);
        if (teamError) throw teamError;
      }
      setTeams(prev => prev.map(t => t.id !== teamId ? t : {
        ...t,
        captain: wasCaptain ? name : t.captain,
        participants: t.participants.map(p => p.id === memberId ? { ...p, name } : p),
      }));
    } catch (error) {
      console.error('Error renaming player:', error);
      fail("Error", "Failed to rename player");
    }
  };

  const renamePoolPlayer = (id: string, newName: string) => {
    const name = newName.trim();
    if (!name) return;
    if (nameTaken(name, id)) {
      fail("Name already taken", `There's already a player called ${name}`);
      return;
    }
    savePool(participants.map(p => p.id === id ? { ...p, name } : p));
  };

  const removePoolPlayer = (id: string) => {
    savePool(participants.filter(p => p.id !== id));
  };

  const makeTeamCaptain = async (teamId: string, member: Participant) => {
    const team = teams.find(t => t.id === teamId);
    if (!team || team.captain === member.name) return;
    // Teams start out named after their captain; follow the new captain if the name was never changed
    const followName = team.name === `Team ${team.captain}`
      && !teams.some(t => t.id !== teamId && t.name === `Team ${member.name}`);
    const newTeamName = followName ? `Team ${member.name}` : team.name;
    try {
      const { error } = await supabase.from('teams').update({ captain: member.name }).eq('id', teamId);
      if (error) throw error;
      if (followName) await renameTeamEverywhere(teamId, team.name, newTeamName);
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, captain: member.name, name: newTeamName } : t));
      toast({ title: "New captain", description: `${member.name} is now captain of ${newTeamName}` });
    } catch (error) {
      console.error('Error changing captain:', error);
      fail("Error", "Failed to change captain");
    }
  };

  const movePlayer = async (member: Participant, fromTeamId: string, toTeamId: string) => {
    const from = teams.find(t => t.id === fromTeamId);
    const to = teams.find(t => t.id === toTeamId);
    if (!from || !to) return;
    if (from.captain === member.name) {
      fail("Can't move a captain", "Make someone else captain first");
      return;
    }
    try {
      const { error } = await supabase.from('participants').update({ team_id: toTeamId }).eq('id', member.id);
      if (error) throw error;
      setTeams(prev => prev.map(t => {
        if (t.id === fromTeamId) return { ...t, participants: t.participants.filter(p => p.id !== member.id) };
        if (t.id === toTeamId) return { ...t, participants: [...t.participants, { ...member, team_id: toTeamId }] };
        return t;
      }));
      toast({ title: "Player moved", description: `${member.name} moved to ${to.name}. Points already earned stay with ${from.name}.` });
    } catch (error) {
      console.error('Error moving player:', error);
      fail("Error", "Failed to move player");
    }
  };

  // Removing a player deletes their individual scores and matches (cascade), so team totals are recalculated
  const removePlayer = async (member: Participant, teamId: string) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;
    if (team.captain === member.name) {
      fail("Can't remove a captain", "Make someone else captain first");
      return;
    }
    try {
      const { error } = await supabase.from('participants').delete().eq('id', member.id);
      if (error) throw error;
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, participants: t.participants.filter(p => p.id !== member.id) } : t));
      await recalculateTeamTotals();
      toast({ title: "Player removed", description: `${member.name} has been removed from ${team.name}` });
    } catch (error) {
      console.error('Error removing participant:', error);
      fail("Error", "Failed to remove player");
    }
  };

  // Before the draft starts, a captain pick can be undone: the team is deleted and the player goes back to the pool
  const undoCaptain = async (team: Team) => {
    try {
      const { error } = await supabase.from('teams').delete().eq('id', team.id);
      if (error) throw error;
      setTeams(prev => prev.filter(t => t.id !== team.id));
      savePool([...participants, { id: Date.now().toString(), name: team.captain }]);
    } catch (error) {
      console.error('Error removing captain:', error);
      fail("Error", "Failed to remove captain");
    }
  };

  // Late arrivals: add a player straight onto a team after the draft
  const addPlayerToTeam = async (teamId: string) => {
    const name = (lateAddNames[teamId] || '').trim();
    if (!name) return;
    if (nameTaken(name)) {
      fail("Name already taken", `There's already a player called ${name}`);
      return;
    }
    try {
      const { data, error } = await supabase.from('participants').insert([{ team_id: teamId, name }]).select().single();
      if (error) throw error;
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, participants: [...t.participants, { id: data.id, name, team_id: teamId }] } : t));
      setLateAddNames(prev => ({ ...prev, [teamId]: '' }));
    } catch (error) {
      console.error('Error adding player:', error);
      fail("Error", "Failed to add player");
    }
  };

  const startRename = (next: NonNullable<typeof renaming>) => {
    renameCommitted.current = false;
    setRenaming(next);
  };

  // Enter and the blur that follows both land here; only the first one counts
  const commitRename = () => {
    if (!renaming || renameCommitted.current) return;
    renameCommitted.current = true;
    const { kind, id, teamId, value } = renaming;
    setRenaming(null);
    if (kind === 'team') renameTeam(id, value);
    else if (kind === 'player' && teamId) renamePlayer(teamId, id, value);
    else if (kind === 'pool') renamePoolPlayer(id, value);
  };

  const renameInput = (className = '') => (
    <Input
      ref={renameInputRef}
      value={renaming?.value || ''}
      onChange={(e) => setRenaming(r => r && { ...r, value: e.target.value })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commitRename();
        if (e.key === 'Escape') setRenaming(null);
      }}
      onBlur={commitRename}
      onClick={(e) => e.stopPropagation()}
      className={`h-8 text-sm ${className}`}
    />
  );

  const isRenaming = (kind: 'team' | 'player' | 'pool', id: string) =>
    renaming?.kind === kind && renaming.id === id;

  const teamHeading = (team: Team) => (
    isRenaming('team', team.id) ? renameInput('max-w-[220px] font-semibold') : (
      <button
        className="group flex min-w-0 items-center gap-1.5 text-left"
        onClick={() => startRename({ kind: 'team', id: team.id, value: team.name })}
        title="Rename team"
      >
        <span className="truncate text-lg font-semibold tracking-tight">{team.name}</span>
        <Pencil className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 max-sm:opacity-60" />
      </button>
    )
  );

  // Captain first, then everyone else in draft order
  const orderedMembers = (team: Team) => {
    const captain = team.participants.find(p => p.name === team.captain);
    const others = team.participants
      .filter(p => p.name !== team.captain)
      .filter((p, i, arr) => arr.findIndex(m => m.name === p.name) === i);
    return captain ? [captain, ...others] : others;
  };

  const memberRow = (team: Team, member: Participant, pickNumber: number) => {
    const isCaptain = member.name === team.captain;
    const otherTeams = teams.filter(t => t.id !== team.id);
    const canRestructure = draftComplete;
    const canUndoCaptain = isCaptain && !draftActive && !draftComplete;
    return (
      <div key={member.id} className="flex items-center gap-3 py-2 text-sm">
        <span className="flex w-5 justify-center font-mono text-xs tabular text-muted-foreground">
          {isCaptain ? <Crown className="h-3.5 w-3.5 text-primary" /> : String(pickNumber).padStart(2, '0')}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Avatar traits={member.avatar} name={member.name} colorKey={team.id} size="sm" decorative />
          {isRenaming('player', member.id) ? renameInput() : (
            <span className="truncate font-medium">{member.name}</span>
          )}
          {isCaptain && <Badge variant="default" className="shrink-0">Captain</Badge>}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7 w-7 shrink-0 p-0 text-muted-foreground" aria-label={`Options for ${member.name}`}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuItem onSelect={() => startRename({ kind: 'player', id: member.id, teamId: team.id, value: member.name })}>
              <Pencil className="mr-2 h-4 w-4" /> Rename
            </DropdownMenuItem>
            {!isCaptain && (
              <DropdownMenuItem onSelect={() => makeTeamCaptain(team.id, member)}>
                <Crown className="mr-2 h-4 w-4" /> Make captain
              </DropdownMenuItem>
            )}
            {!isCaptain && canRestructure && otherTeams.map(other => (
              <DropdownMenuItem key={other.id} onSelect={() => movePlayer(member, team.id, other.id)}>
                <ArrowRightLeft className="mr-2 h-4 w-4" /> Move to {other.name}
              </DropdownMenuItem>
            ))}
            {!isCaptain && canRestructure && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => setPendingRemoval({ member, teamId: team.id })}
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Remove from team
                </DropdownMenuItem>
              </>
            )}
            {canUndoCaptain && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => undoCaptain(team)}>
                  <UserMinus className="mr-2 h-4 w-4" /> Remove as captain
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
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
            <p className="label text-center">First pick</p>
            <DialogTitle className="text-center text-xl font-semibold tracking-tight">
              {teamSelectionPhase ? "Choose heads or tails" : "Coin flip"}
            </DialogTitle>
            <DialogDescription className="text-center text-sm text-muted-foreground">
              {teamSelectionPhase
                ? "Each team picks a side, then we flip."
                : <span className="flex flex-wrap justify-center gap-2"><span className="chip">Heads: {teams.find(t => t.id === headsTeamId)?.name}</span><span className="chip">Tails: {teams.find(t => t.id === tailsTeamId)?.name}</span></span>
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
              <p className="label text-center">Flipping…</p>
            )}

            {coinResult && (
              <div className="space-y-2 text-center">
                <p className="text-lg font-semibold tracking-tight text-foreground">{coinResult}</p>
                {showConfetti && (
                  <div className="flex justify-center gap-1.5" aria-hidden>
                    {[0, 1, 2, 3].map(i => <AnswerShape key={i} index={i} className="shape-chip animate-podium-pop" />)}
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove player confirmation */}
      <AlertDialog open={!!pendingRemoval} onOpenChange={(open) => !open && setPendingRemoval(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {pendingRemoval?.member.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Their individual scores and matches will be deleted and team totals recalculated. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => pendingRemoval && removePlayer(pendingRemoval.member, pendingRemoval.teamId)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Draft Complete: manage teams */}
      {draftComplete && (
        <div className="space-y-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Rosters</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Tap a team name to rename it. Use <MoreHorizontal className="inline h-3.5 w-3.5" /> on a player to rename, make captain, move or remove.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {teams.map(team => {
              const members = orderedMembers(team);
              return (
                <Card key={team.id} className="shadow-none">
                  <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                    <div className="min-w-0 flex-1">{teamHeading(team)}</div>
                    <span className="shrink-0 font-mono text-xs tabular text-muted-foreground">
                      {team.participants.length} players
                    </span>
                  </div>
                  <CardContent className="p-5 pt-2">
                    <div className="divide-y divide-border">
                      {members.map((member, i) => memberRow(team, member, i))}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Input
                        placeholder="Add a late arrival"
                        value={lateAddNames[team.id] || ''}
                        onChange={(e) => setLateAddNames(prev => ({ ...prev, [team.id]: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Enter' && addPlayerToTeam(team.id)}
                        className="h-9"
                      />
                      <Button variant="outline" size="sm" className="h-9 w-9 shrink-0 p-0" onClick={() => addPlayerToTeam(team.id)} aria-label={`Add player to ${team.name}`}>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Draft Status */}
      {draftActive && !draftComplete && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-destructive" />
            </span>
            <span className="label text-destructive">Draft live</span>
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
                <CardTitle className="flex items-center justify-between text-lg font-semibold tracking-tight">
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
                    if (isRenaming('pool', participant.id)) {
                      return <div key={participant.id} className="w-40">{renameInput()}</div>;
                    }
                    return (
                      <div
                        key={participant.id}
                        className="inline-flex items-center rounded-md border border-border bg-surface-2 text-sm font-medium"
                      >
                        <button
                          className={`inline-flex items-center gap-1.5 py-1.5 pl-2.5 pr-1 transition-colors ${
                            canCaptain ? 'cursor-pointer hover:text-primary' : 'cursor-default'
                          }`}
                          onClick={() => canCaptain && makeCaptain(participant.id)}
                          title={canCaptain ? 'Make captain' : undefined}
                        >
                          {canCaptain && <Crown className="h-3 w-3 text-muted-foreground" />}
                          {participant.name}
                        </button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="px-1.5 py-1.5 text-muted-foreground hover:text-foreground" aria-label={`Options for ${participant.name}`}>
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
                            <DropdownMenuItem onSelect={() => startRename({ kind: 'pool', id: participant.id, value: participant.name })}>
                              <Pencil className="mr-2 h-4 w-4" /> Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => removePoolPlayer(participant.id)}>
                              <Trash2 className="mr-2 h-4 w-4" /> Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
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
                      <div className="min-w-0 flex-1">{teamHeading(team)}</div>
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
                        {orderedMembers(team).map((member, i) => memberRow(team, member, i))}
                        {team.participants.filter(member => member.name !== team.captain).length === 0 && (
                          <p className="py-2 text-sm text-muted-foreground">No picks yet</p>
                        )}
                      </div>

                      {onTheClock && participants.length > 0 && (
                        <div className="mt-4 rounded-lg border border-dashed border-primary/30 bg-primary/5 p-3">
                          <p className="label mb-2 text-primary">Make your pick</p>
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
