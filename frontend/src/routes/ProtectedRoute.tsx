import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { NeonScreen } from "../components/ui/NeonCat";
import { useAuth } from "../features/auth/useAuth";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <NeonScreen app="MemoCat" />;
  if (!user) {
    // Back where we were after signing in (e.g. Messages, opened on its own).
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}
