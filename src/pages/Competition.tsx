import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Copy, Share2, Trophy, Award, AlertCircle, Eye, Flag, Users, Swords, SlidersHorizontal, BarChart3, Settings } from "lucide-react";
import { KdMark } from "@/components/KdMark";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import TeamDraft from '@/components/TeamDraft';
import Activities from '@/components/Activities';
import Scoring from '@/components/Scoring';
import Dashboard from '@/components/Dashboard';
import CompetitionResults from '@/components/CompetitionResults';
import Roast from '@/components/Roast';
import AnalystChat from '@/components/AnalystChat';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import CompetitionSettings from '@/components/CompetitionSettings';
import { CompetitionTheme } from '@/components/theme/theme';
import { isThemeId, DEFAULT_THEME } from '@/components/theme/themeConfig';
import { RecapHostProvider } from '@/components/recap/RecapHost';

const Competition = () => {
  const { code } = useParams();
  const [competition, setCompetition] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showEndModal, setShowEndModal] = useState(false);
  const [endingCompetition, setEndingCompetition] = useState(false);
  const [aiView, setAiView] = useState<'analyst' | 'roast'>('analyst');

  useEffect(() => {
    if (code) {
      loadCompetition();
    }
  }, [code]);

  // Theme (and name/status) changes made in another tab or on another device show up live.
  const competitionId: string | undefined = competition?.id;
  useEffect(() => {
    if (!competitionId) return;
    const channel = supabase
      .channel(`competition-${competitionId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'competitions', filter: `id=eq.${competitionId}` }, payload => {
        const row = payload.new as { theme?: string; name?: string; status?: string };
        setCompetition(c => (c ? { ...c, theme: row.theme ?? c.theme, name: row.name ?? c.name, status: row.status ?? c.status } : c));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [competitionId]);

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

  const copyCodeToClipboard = () => {
    navigator.clipboard.writeText(code || '');
    toast({
      title: "Code copied!",
      description: "Competition code copied to clipboard",
    });
  };

  const shareViewOnlyUrl = () => {
    const viewUrl = `${window.location.origin}/view/${code}`;
    navigator.clipboard.writeText(viewUrl);
    toast({
      title: "View link copied!",
      description: "View-only link copied to clipboard",
    });
  };

  const endCompetition = async () => {
    if (!competition) return;
    
    setEndingCompetition(true);
    try {
      const { error } = await supabase
        .from('competitions')
        .update({ status: 'ended' })
        .eq('id', competition.id);

      if (error) throw error;

      setCompetition({ ...competition, status: 'ended' });
      setShowEndModal(false);
      
      toast({
        title: "Competition Ended!",
        description: "The competition has been finalized. View the results below!",
      });
    } catch (error) {
      console.error('Error ending competition:', error);
      toast({
        title: "Error",
        description: "Failed to end competition. Please try again.",
        variant: "destructive",
      });
    } finally {
      setEndingCompetition(false);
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
          <h1 className="text-2xl font-semibold tracking-tight">Competition not found</h1>
          <p className="mt-2 mb-6 text-sm text-muted-foreground">No competition matches the code <span className="font-mono text-foreground">{code}</span>.</p>
          <Button onClick={() => window.location.href = '/'}>
            Return to Home
          </Button>
        </div>
      </div>
    );
  }

  // Show results screen if competition is ended
  if (competition?.status === 'ended') {
    return (
      <>
        <CompetitionTheme theme={competition.theme} />
        <div className="page-bg px-4 pt-6 sm:px-6">
          <a href={`/dawg/${code}`} className="score-row mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 font-semibold">
            <Award className="h-5 w-5 shrink-0" aria-hidden />
            <span className="flex-1">Dawg of the Year: load the votes and run the show</span>
            <span aria-hidden>→</span>
          </a>
        </div>
        <CompetitionResults competitionCode={code} competitionId={competition.id} />
      </>
    );
  }

  return (
    <RecapHostProvider>
    <div className="min-h-screen">
      <CompetitionTheme theme={competition.theme} />
      {/* End Competition Modal */}
      <Dialog open={showEndModal} onOpenChange={setShowEndModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <AlertCircle className="h-5 w-5 text-destructive mr-2" />
              End Competition?
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to end this competition? Once ended, you won't be able to edit activities, scores, or team compositions anymore. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex space-x-2">
            <Button 
              variant="outline" 
              onClick={() => setShowEndModal(false)}
              disabled={endingCompetition}
            >
              Cancel
            </Button>
            <Button 
              variant="destructive" 
              onClick={endCompetition}
              disabled={endingCompetition}
            >
              {endingCompetition ? "Ending..." : "Yes, End Competition"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="border-b border-border">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <a href="/" className="label inline-flex items-center gap-1.5 transition-colors hover:text-foreground">
                <Trophy className="h-3 w-3" /> Boast
              </a>
              <h1 className="mt-1.5 truncate text-2xl font-semibold tracking-tight sm:text-3xl">{competition.name}</h1>
              <button
                onClick={copyCodeToClipboard}
                className="group mt-2 inline-flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1 font-mono text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
                title="Copy code"
              >
                {code}
                <Copy className="h-3 w-3 opacity-60 group-hover:opacity-100" />
              </button>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href={`/dawg/${code}`}>
                  <Award className="h-4 w-4" />
                  <span className="hidden sm:inline">Dawg of the Year</span>
                </a>
              </Button>
              <Button variant="outline" size="sm" onClick={shareViewOnlyUrl}>
                <Eye className="h-4 w-4" />
                <span className="hidden sm:inline">Share view</span>
              </Button>
              <Button 
                variant="destructive" 
                size="sm"
                onClick={() => setShowEndModal(true)}
              >
                <Flag className="h-4 w-4" />
                <span className="hidden sm:inline">End Competition</span>
                <span className="sm:hidden">End</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-6">
        <Tabs defaultValue="draft" className="w-full">
          <div className="nav-dock sticky top-0 z-40 -mx-4 mb-8 px-4 py-3">
            <TabsList className="grid w-full grid-cols-6 sm:inline-grid sm:w-auto">
              <TabsTrigger value="draft" className="gap-2 px-1 text-xs sm:px-5 sm:text-sm"><Users className="hidden h-4 w-4 sm:block" />Draft</TabsTrigger>
              <TabsTrigger value="activities" className="gap-2 px-1 text-xs sm:px-5 sm:text-sm"><Swords className="hidden h-4 w-4 sm:block" />Activities</TabsTrigger>
              <TabsTrigger value="scoring" className="gap-2 px-1 text-xs sm:px-5 sm:text-sm"><SlidersHorizontal className="hidden h-4 w-4 sm:block" />Scoring</TabsTrigger>
              <TabsTrigger value="dashboard" className="gap-2 px-1 text-xs sm:px-5 sm:text-sm"><BarChart3 className="hidden h-4 w-4 sm:block" />Standings</TabsTrigger>
              <TabsTrigger value="ai" className="gap-2 px-1 text-xs sm:px-5 sm:text-sm"><KdMark className="kd-mark--sm hidden sm:inline-flex" />KD</TabsTrigger>
              <TabsTrigger value="settings" className="gap-2 px-1 text-xs sm:px-5 sm:text-sm" aria-label="Settings"><Settings className="h-4 w-4" /><span className="hidden sm:inline">Settings</span></TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="draft">
            <TeamDraft competitionCode={code} competitionId={competition.id} />
          </TabsContent>

          <TabsContent value="activities">
            <Activities competitionCode={code} competitionId={competition.id} />
          </TabsContent>

          <TabsContent value="scoring">
            <Scoring competitionCode={code} competitionId={competition.id} />
          </TabsContent>

          <TabsContent value="dashboard">
            <Dashboard competitionCode={code} competitionId={competition.id} />
          </TabsContent>

          <TabsContent value="ai" className="space-y-6">
            <ToggleGroup
              type="single"
              value={aiView}
              onValueChange={v => v && setAiView(v as 'analyst' | 'roast')}
              className="segmented grid w-full grid-cols-2 gap-1.5 rounded-[1.125rem] border border-border bg-card p-1.5 pb-2 sm:inline-grid sm:w-auto"
              aria-label="KD tools"
            >
              {([
                { value: 'analyst', label: 'Questions' },
                { value: 'roast', label: 'Roast' },
              ] as const).map(o => (
                <ToggleGroupItem
                  key={o.value}
                  value={o.value}
                  className="segmented-item h-9 rounded-xl px-7 text-sm font-semibold text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {o.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {aiView === 'analyst' ? (
              <AnalystChat competitionId={competition.id} />
            ) : (
              <Roast competitionId={competition.id} />
            )}
          </TabsContent>

          <TabsContent value="settings">
            <CompetitionSettings
              competitionId={competition.id}
              theme={isThemeId(competition.theme) ? competition.theme : DEFAULT_THEME}
              onThemeChange={theme => setCompetition(c => (c ? { ...c, theme } : c))}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
    </RecapHostProvider>
  );
};

export default Competition;
