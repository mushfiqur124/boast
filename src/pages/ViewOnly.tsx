import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import Dashboard from '@/components/Dashboard';
import Roast from '@/components/Roast';
import AnalystChat from '@/components/AnalystChat';
import { CompetitionTheme } from '@/components/theme/theme';

const ViewOnly = () => {
  const { code } = useParams();
  const [competition, setCompetition] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (code) {
      loadCompetition();
    }
  }, [code]);

  const loadCompetition = async () => {
    try {
      const { data, error } = await supabase
        .from('competitions')
        .select('*')
        .eq('code', code)
        .single();

      if (error) {
        console.error('Error loading competition:', error);
        setCompetition(null);
      } else {
        setCompetition(data);
      }
    } catch (error) {
      console.error('Error loading competition:', error);
      setCompetition(null);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary"></div>
          <p className="text-sm text-muted-foreground">Loading competition…</p>
        </div>
      </div>
    );
  }

  if (!competition) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="surface max-w-sm p-8 text-center">
          <p className="eyebrow">Error</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Competition not found</h1>
          <p className="mt-2 mb-6 text-sm text-muted-foreground">No competition matches the code <span className="font-mono text-foreground">{code}</span>.</p>
          <Button onClick={() => window.location.href = '/'}>
            Return to Home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <CompetitionTheme theme={competition.theme} />
      {/* Header */}
      <div className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="container mx-auto px-4 py-5">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2">
                <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="eyebrow">Spectator view</span>
              </div>
              <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{competition.name}</h1>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              Live
            </div>
          </div>
        </div>
      </div>

      {/* Dashboard Content */}
      <div className="container mx-auto px-4 py-8">
        <Dashboard competitionCode={code} competitionId={competition.id} />
        <section className="mt-12 border-t border-border pt-10">
          <div className="mb-5">
            <p className="eyebrow">Ask KD</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">KD has opinions about these results</h2>
          </div>
          <AnalystChat competitionId={competition.id} />
        </section>
        <section className="mt-12 border-t border-border pt-10">
          <Roast competitionId={competition.id} readOnly />
        </section>
      </div>
    </div>
  );
};

export default ViewOnly; 