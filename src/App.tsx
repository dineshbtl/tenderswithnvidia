import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import Auth from "./pages/Auth";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/Dashboard";
import Sources from "./pages/Sources";
import Keywords from "./pages/Keywords";
import TenderDetail from "./pages/TenderDetail";
import NotFound from "./pages/NotFound";
import CreateTender from "./pages/CreateTender";
import TenderList from "./pages/TenderList";
import TenderDetails from "./pages/TenderDetails";
import CompanyProfile from "./pages/CompanyProfile";
import ImportTender from "./pages/ImportTender";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/sources" element={<Sources />} />
                <Route path="/keywords" element={<Keywords />} />
                <Route path="/tender/:id" element={<TenderDetail />} />
                <Route path="/create" element={<CreateTender />} />
                <Route path="/import" element={<ImportTender />} />
                <Route path="/tenders" element={<TenderList />} />
                <Route path="/tenders/:id" element={<TenderDetails />} />
                <Route path="/company" element={<CompanyProfile />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
