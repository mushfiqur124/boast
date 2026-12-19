import { CompetitionTheme } from '@/components/theme/theme';
import { DEFAULT_THEME } from '@/components/theme/themeConfig';
import React from 'react';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trophy, Users, Zap, ArrowRight, Swords } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const Index = () => {
  const [competitionName, setCompetitionName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const generateCompetitionCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  };

  const handleCreateCompetition = async () => {
    if (!competitionName.trim()) {
      toast({
        title: "Competition Name Required",
        description: "Please enter a competition name.",
        variant: "destructive",
      });
      return;
    }
    
    setLoading(true);
    try {
      const code = generateCompetitionCode();
      
      const { data, error } = await supabase
        .from('competitions')
        .insert([
          {
            name: competitionName.trim(),
            code: code
          }
        ])
        .select()
        .single();

      if (error) throw error;

      toast({
        title: "Competition Created!",
        description: `Competition "${competitionName}" created with code ${code}`,
      });

      navigate(`/competition/${code}`);
    } catch (error) {
      console.error('Error creating competition:', error);
      toast({
        title: "Error",
        description: "Failed to create competition. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleJoinCompetition = async () => {
    if (!joinCode.trim()) {
      toast({
        title: "Competition Code Required",
        description: "Please enter a competition code.",
        variant: "destructive",
      });
      return;
    }
    
    if (joinCode.length !== 6) {
      toast({
        title: "Invalid Code Length",
        description: "Competition code must be exactly 6 characters.",
        variant: "destructive",
      });
      return;
    }
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('competitions')
        .select('*')
        .eq('code', joinCode.toUpperCase())
        .single();

      if (error) {
        toast({
          title: "Competition Not Found",
          description: "Please check the code and try again.",
          variant: "destructive",
        });
        return;
      }

      navigate(`/competition/${joinCode.toUpperCase()}`);
    } catch (error) {
      console.error('Error joining competition:', error);
      toast({
        title: "Error",
        description: "Failed to join competition. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const preview = [
    { name: 'Team Anaf', score: 245, delta: '+50' },
    { name: 'Team Kostov', score: 210, delta: '+10' },
    { name: 'Team Arjun', score: 165, delta: '−5' },
  ];

  return (
    <div className="relative min-h-screen">
      <CompetitionTheme theme={DEFAULT_THEME} />
      {/* Nav */}
      <header className="container mx-auto flex items-center justify-between px-4 py-6">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Trophy className="h-4 w-4" />
          </div>
          <span className="text-lg font-semibold tracking-tight">Boast</span>
        </div>
        <span className="hidden text-sm text-muted-foreground sm:block">For friend groups who take games too seriously</span>
      </header>

      <main className="container mx-auto px-4 pb-24 pt-10 lg:pt-20">
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
          {/* Left: pitch + actions */}
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Draft. Compete. Boast.
            </div>
            <h1 className="text-5xl font-semibold leading-[1.02] tracking-tighter sm:text-6xl lg:text-7xl">
              Settle it.
              <br />
              <span className="text-muted-foreground">Keep score.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground">
              Run your own olympics. Draft teams, log every match, and see who comes out on top.
            </p>

            <div className="mt-10 max-w-md space-y-3">
              <div className="surface p-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="competition-name"
                    aria-label="Competition name"
                    placeholder="Name your competition"
                    value={competitionName}
                    onChange={(e) => setCompetitionName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateCompetition()}
                    className="h-11 border-transparent bg-transparent hover:border-transparent focus-visible:border-transparent focus-visible:ring-0"
                  />
                  <Button onClick={handleCreateCompetition} disabled={loading} className="h-11 shrink-0 px-5">
                    {loading ? "Creating..." : <>Start <ArrowRight className="h-4 w-4" /></>}
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-3 py-1">
                <div className="h-px flex-1 bg-border" />
                <span className="label">or join with a code</span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <div className="surface p-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="join-code"
                    aria-label="Competition code"
                    placeholder="ABC123"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => e.key === 'Enter' && handleJoinCompetition()}
                    className="h-11 border-transparent bg-transparent font-mono text-lg font-semibold uppercase tracking-[0.15em] hover:border-transparent focus-visible:border-transparent focus-visible:ring-0"
                    maxLength={6}
                  />
                  <Button variant="outline" onClick={handleJoinCompetition} disabled={loading} className="h-11 shrink-0 px-5">
                    {loading ? "Joining..." : "Join"}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: hero illustration */}
          <div className="relative flex justify-center lg:justify-end">
            <div className="relative w-72 sm:w-80 lg:w-[26rem]">
              {/* soft backdrop so the figure sits in the page */}
              <div aria-hidden className="absolute inset-x-[-15%] top-[12%] bottom-[8%] -z-10 rounded-full bg-[radial-gradient(closest-side,hsl(var(--primary)/0.10),transparent)]" />
              <img
                src="/landing-page-image.png"
                alt="Friends celebrating on a podium with a trophy"
                className="relative h-auto w-full select-none"
                draggable={false}
              />
              {/* ground shadow */}
              <div aria-hidden className="absolute -bottom-3 left-[8%] right-[4%] -z-10 h-8 rounded-[100%] bg-foreground/10 blur-xl" />
              <div className="surface absolute top-[16%] -left-6 hidden items-center gap-3 whitespace-nowrap px-4 py-3 shadow-xl shadow-black/[0.06] sm:flex lg:-left-32">
                <Swords className="h-4 w-4 text-primary" />
                <span className="text-sm"><span className="font-medium">Nikhil</span> <span className="text-muted-foreground">def.</span> <span className="text-muted-foreground">Kostov</span></span>
                <span className="label">Arm wrestle</span>
              </div>
            </div>
          </div>
        </div>

        {/* Live leaderboard preview */}
        <div className="mx-auto mt-24 max-w-2xl">
            <div className="surface overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div>
                  <p className="label">Live standings</p>
                  <p className="mt-1 font-semibold tracking-tight">Summer Games</p>
                </div>
                <div className="flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                  Live
                </div>
              </div>
              <div className="divide-y divide-border">
                {preview.map((team, i) => (
                  <div key={team.name} className={`flex items-center gap-4 px-5 py-4 ${i === 0 ? 'bg-primary/[0.04]' : ''}`}>
                    <span className={`w-5 font-mono text-sm tabular ${i === 0 ? 'text-primary' : 'text-muted-foreground'}`}>{i + 1}</span>
                    <span className="flex-1 font-medium">{team.name}</span>
                    <span className={`font-mono text-xs tabular ${team.delta.startsWith('+') ? 'text-success' : 'text-destructive'}`}>{team.delta}</span>
                    <span className="w-14 text-right text-xl font-semibold tabular tracking-tight">{team.score}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 divide-x divide-border border-t border-border">
                {[
                  { label: 'Activities', value: '12' },
                  { label: 'Players', value: '16' },
                  { label: 'Matches', value: '38' },
                ].map(stat => (
                  <div key={stat.label} className="px-5 py-4">
                    <p className="label">{stat.label}</p>
                    <p className="mt-1 text-2xl font-semibold tabular tracking-tight">{stat.value}</p>
                  </div>
                ))}
              </div>
            </div>
        </div>

        {/* Features */}
        <div className="mx-auto mt-32 grid max-w-6xl gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-3">
          {[
            { icon: Users, title: 'Team draft', body: 'Coin flip for first pick, then draft players onto teams.' },
            { icon: Zap, title: 'Live scoring', body: 'Team games, scores, placements and head-to-head matches.' },
            { icon: Trophy, title: 'Final results', body: 'Standings, podiums and an MVP when the games are over.' },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="bg-card p-8">
              <Icon className="h-5 w-5 text-primary" />
              <h3 className="mt-6 font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};

export default Index;
