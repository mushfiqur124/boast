
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Competition from "./pages/Competition";
import ViewOnly from "./pages/ViewOnly";
import NotFound from "./pages/NotFound";
import Play from "./pages/Play";
import PlayerHome from "./pages/PlayerHome";
import Cutscenes from './pages/Cutscenes';
import DawgOfTheYear from "./pages/DawgOfTheYear";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/competition/:code" element={<Competition />} />
          <Route path="/view/:code" element={<ViewOnly />} />
          <Route path="/play/:code" element={<Play />} />
          <Route path="/p/:code" element={<PlayerHome />} />
          <Route path="/dawg/:code" element={<DawgOfTheYear />} />
          <Route path="/cutscenes/:code" element={<Cutscenes />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
