import { CompetitionTheme } from '@/components/theme/theme';
import { DEFAULT_THEME } from '@/components/theme/themeConfig';
import React from 'react';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trophy, ArrowRight, Crown } from "lucide-react";
import { AnswerShape } from "@/components/trivia/AnswerShape";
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

  // Sample standings for the preview board, drawn with the app's own scoreboard rows.
  const preview = [
    { name: 'Team Anaf', score: 245, last: '+50 beer pong' },
    { name: 'Team Kostov', score: 210, last: '+10 planks' },
    { name: 'Team Arjun', score: 165, last: 'lost the arm wrestle' },
  ];

  // Sticker results that pop in beside the podium crew, like a night's worth of scores.
  const stickers = [
    { tone: 0, who: 'Nikhil', what: 'beat Kostov', game: 'Arm wrestle', place: 'lg:-left-52 top-[6%] -rotate-3' },
    { tone: 1, who: 'Team Anaf', what: '+50', game: 'Beer pong', place: 'lg:-left-44 top-[30%] rotate-2' },
    { tone: 2, who: 'Ash', what: 'took 1st', game: 'Planks', place: 'lg:-left-56 top-[54%] -rotate-2' },
  ];
  const TONE_FILL = ['fill-[hsl(var(--k-red))]', 'fill-[hsl(var(--k-blue))]', 'fill-[hsl(var(--k-yellow))]', 'fill-[hsl(var(--k-green))]'];

  const steps = [
    { tone: 'red', title: 'Draft teams', body: 'Coin flip for first pick, then draft players onto teams.' },
    { tone: 'blue', title: 'Score everything', body: 'Team games, scores, placements and head-to-head matches.' },
    { tone: 'yellow', title: 'Play trivia with KD', body: 'Live questions on everyone’s phone, roasts included.' },
    { tone: 'green', title: 'Crown a champion', body: 'Standings, podiums and an MVP when the games are over.' },
  ];

  return (
    <div className="relative min-h-screen">
      <CompetitionTheme theme={DEFAULT_THEME} />
      <header className="container mx-auto flex items-center justify-between px-4 py-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[hsl(var(--k-yellow))] text-[hsl(var(--surface-ink))] shadow-[0_3px_0_hsl(var(--edge-gold))]">
            <Trophy className="h-5 w-5" />
          </div>
          <span className="text-2xl font-black tracking-tight">Boast</span>
        </div>
        <span className="hidden text-sm font-semibold text-muted-foreground sm:block">For friend groups who take games too seriously</span>
      </header>

      <main className="container mx-auto px-4 pb-24">
        <section className="mx-auto grid max-w-6xl items-center gap-10 pt-2 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-10">
          <div className="min-w-0">
            <h1 className="break-words text-6xl font-black leading-[0.95] tracking-tight sm:text-7xl xl:text-[5.5rem]">
              Settle it.
              <br />
              Keep score.
            </h1>
            <p className="mt-6 max-w-md text-xl font-semibold leading-snug text-muted-foreground">
              Run your own olympics: draft teams, score every match, crown a winner.
            </p>

            <div className="mt-9 max-w-md space-y-3">
              <div className="surface p-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="competition-name"
                    aria-label="Competition name"
                    placeholder="Name your competition"
                    value={competitionName}
                    onChange={(e) => setCompetitionName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateCompetition()}
                    className="h-12 border-transparent bg-transparent text-base hover:border-transparent focus-visible:border-transparent focus-visible:ring-0"
                  />
                  <Button onClick={handleCreateCompetition} disabled={loading} className="h-12 shrink-0 px-6 text-base font-extrabold">
                    {loading ? "Creating…" : <>Start <ArrowRight className="h-4 w-4" /></>}
                  </Button>
                </div>
              </div>

              <p className="pt-1 text-center text-sm font-semibold text-muted-foreground">Got a code? Jump in.</p>

              <div className="surface p-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="join-code"
                    aria-label="Competition code"
                    placeholder="ABC123"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => e.key === 'Enter' && handleJoinCompetition()}
                    className="h-12 border-transparent bg-transparent font-mono text-lg font-bold hover:border-transparent focus-visible:border-transparent focus-visible:ring-0"
                    maxLength={6}
                  />
                  <Button variant="outline" onClick={handleJoinCompetition} disabled={loading} className="h-12 shrink-0 px-6 text-base font-extrabold">
                    {loading ? "Joining…" : "Join"}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="relative flex min-w-0 justify-center lg:justify-end">
            <div className="relative w-72 sm:w-80 lg:w-[25rem]">
              <img
                src="/landing-page-image.png"
                alt="Friends celebrating on a podium with a trophy"
                className="relative h-auto w-full select-none"
                draggable={false}
              />
              <ul className="hidden sm:block" aria-label="Recent results">
                {stickers.map((st, i) => (
                  <li
                    key={st.who}
                    className={`absolute -left-10 flex items-center gap-2.5 whitespace-nowrap rounded-2xl bg-[hsl(var(--paper))] px-3.5 py-2.5 text-[hsl(var(--surface-ink))] shadow-[0_4px_0_hsl(var(--edge-ink)/0.45)] animate-rise-in motion-reduce:animate-none ${st.place}`}
                    style={{ animationDelay: `${0.25 + i * 0.35}s` }}
                  >
                    <AnswerShape index={st.tone} className={`h-5 w-5 ${TONE_FILL[st.tone]}`} />
                    <span className="text-[0.9375rem] font-extrabold">{st.who}</span>
                    <span className="text-[0.9375rem] font-semibold">{st.what}</span>
                    <span className="chip">{st.game}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto mt-24 grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
          <div className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="section-title">Summer Games</h2>
              <span className="chip !bg-[hsl(var(--k-red))] !text-[hsl(var(--paper))]">Live</span>
            </div>
            <ol className="space-y-2.5">
              {preview.map((team, i) => (
                <li key={team.name} className="score-row" data-leader={i === 0 || undefined}>
                  <span className="score-row-rank tabular">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="score-row-name">
                      {team.name}
                      {i === 0 && <Crown className="score-row-crown" aria-label="Leading" />}
                    </h3>
                    <p className="score-row-players">{team.last}</p>
                  </div>
                  <span className="score-row-score tabular">
                    {team.score}
                    <span className="score-row-unit">pts</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="min-w-0 space-y-4">
            <h2 className="section-title">How a night goes</h2>
            <ol className="grid gap-3 sm:grid-cols-2">
              {steps.map((step, i) => (
                <li key={step.title} className="answer-btn cursor-default !items-start" data-tone={step.tone}>
                  <AnswerShape index={i} className="answer-btn-shape mt-0.5 fill-current" />
                  <div className="min-w-0">
                    <h3 className="text-lg font-black leading-tight">{step.title}</h3>
                    <p className="mt-1 text-[0.9375rem] font-semibold leading-snug opacity-90">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Index;
