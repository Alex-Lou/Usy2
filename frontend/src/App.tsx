import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./components/errors/ErrorBoundary";
import { AppLayout } from "./components/layout/AppLayout";
import { NeonScreen } from "./components/ui/NeonCat";
import { LoginPage } from "./features/auth/LoginPage";
import { FeedPage } from "./features/feed/FeedPage";
import { MyProfileRedirect } from "./features/profile/MyProfileRedirect";
import { ProtectedRoute } from "./routes/ProtectedRoute";

// Pages other than the feed load on first visit, so the app opens with less code to fetch and run.
const AlbumsPage = lazy(() => import("./features/albums/AlbumsPage").then((m) => ({ default: m.AlbumsPage })));
const AlbumPage = lazy(() => import("./features/albums/AlbumPage").then((m) => ({ default: m.AlbumPage })));
const GamesHub = lazy(() => import("./features/games/GamesHub").then((m) => ({ default: m.GamesHub })));
const MorpionPage = lazy(() => import("./features/games/MorpionPage").then((m) => ({ default: m.MorpionPage })));
const SnakePage = lazy(() => import("./features/games/SnakePage").then((m) => ({ default: m.SnakePage })));
const QuizPage = lazy(() => import("./features/quiz/QuizPage").then((m) => ({ default: m.QuizPage })));
const NousPage = lazy(() => import("./features/nous/NousPage").then((m) => ({ default: m.NousPage })));
const LivePage = lazy(() => import("./features/live/LivePage").then((m) => ({ default: m.LivePage })));
const NavalPage = lazy(() => import("./features/naval/NavalPage").then((m) => ({ default: m.NavalPage })));
const SudokuPage = lazy(() => import("./features/games/sudoku/SudokuPage").then((m) => ({ default: m.SudokuPage })));
const PostPage = lazy(() => import("./features/feed/PostPage").then((m) => ({ default: m.PostPage })));
const ProfilePage = lazy(() => import("./features/profile/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const MyProfilePage = lazy(() => import("./features/profile/MyProfilePage").then((m) => ({ default: m.MyProfilePage })));
const SharedWidgetsPage = lazy(() => import("./features/couple/SharedWidgetsPage").then((m) => ({ default: m.SharedWidgetsPage })));
const MyColorsPage = lazy(() => import("./features/profile/MyColorsPage").then((m) => ({ default: m.MyColorsPage })));
const StylePage = lazy(() => import("./features/couple/StylePage").then((m) => ({ default: m.StylePage })));
const SettingsPage = lazy(() => import("./features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const OurProfilePage = lazy(() => import("./features/couple/OurProfilePage").then((m) => ({ default: m.OurProfilePage })));
const JournalPage = lazy(() => import("./features/journal/JournalPage").then((m) => ({ default: m.JournalPage })));
const ChallengePage = lazy(() => import("./features/challenge/ChallengePage").then((m) => ({ default: m.ChallengePage })));
const CrosswordPage = lazy(() => import("./features/crossword/CrosswordPage").then((m) => ({ default: m.CrosswordPage })));
const PetitBacPage = lazy(() => import("./features/petitbac/PetitBacPage").then((m) => ({ default: m.PetitBacPage })));
const DatesPage = lazy(() => import("./features/couple/DatesPage").then((m) => ({ default: m.DatesPage })));
const MessagesApp = lazy(() => import("./features/messages/MessagesApp").then((m) => ({ default: m.MessagesApp })));
const MojilabApp = lazy(() => import("./features/mojilab/app/MojilabApp").then((m) => ({ default: m.MojilabApp })));
const SearchPage = lazy(() => import("./features/search/SearchPage").then((m) => ({ default: m.SearchPage })));

function ToMessages() {
  const { search } = useLocation();
  return <Navigate to={`/messages${search}`} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* Messages, the app apart: full screen, without MemoCat's bars, its own sign-in. */}
      <Route
        path="/messages"
        element={
          <ErrorBoundary full>
            <Suspense fallback={<NeonScreen app="MemoChat" />}>
              <MessagesApp />
            </Suspense>
          </ErrorBoundary>
        }
      />
      {/* (⚗) Mojilab, the app apart (capacitor.config.ts): full screen, the account's sign-in. */}
      <Route
        path="/mojilab"
        element={
          <ErrorBoundary full>
            <ProtectedRoute>
              <Suspense fallback={null}>
                <MojilabApp />
              </Suspense>
            </ProtectedRoute>
          </ErrorBoundary>
        }
      />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<FeedPage />} />
        <Route path="/posts/:id" element={<PostPage />} />
        <Route path="/albums" element={<AlbumsPage />} />
        <Route path="/albums/:id" element={<AlbumPage />} />
        {/* The old chat: Messages replaces it (old links and notifications, ?m=42 kept). */}
        <Route path="/chat" element={<ToMessages />} />
        <Route path="/jeux" element={<GamesHub />} />
        <Route path="/jeux/morpion" element={<MorpionPage />} />
        <Route path="/jeux/snake" element={<SnakePage />} />
        <Route path="/jeux/sudoku" element={<SudokuPage />} />
        <Route path="/jeux/mots-fleches" element={<CrosswordPage />} />
        <Route path="/jeux/petit-bac" element={<PetitBacPage />} />
        <Route path="/jeux/quiz" element={<QuizPage />} />
        <Route path="/jeux/nous" element={<NousPage />} />
        <Route path="/jeux/direct" element={<LivePage />} />
        <Route path="/jeux/bataille" element={<NavalPage />} />
        {/* Moka's house and the fishing game are gone: old links land on the games. */}
        <Route path="/jeux/chat/*" element={<Navigate to="/jeux" replace />} />
        {/* My four spaces (see SpaceSwitcher), all under /profile. */}
        <Route path="/profile" element={<MyProfileRedirect />} />
        <Route path="/profile/moi" element={<MyProfilePage />} />
        <Route path="/profile/nous" element={<OurProfilePage />} />
        <Route path="/profile/barre" element={<SharedWidgetsPage />} />
        <Route path="/profile/couleurs" element={<MyColorsPage />} />
        <Route path="/profile/style" element={<StylePage />} />
        <Route path="/profile/edit" element={<Navigate to="/profile/moi" replace />} />
        <Route path="/widgets" element={<Navigate to="/profile/barre" replace />} />
        {/* All the settings, in folding categories (☰ menu, account menu). */}
        <Route path="/reglages" element={<SettingsPage />} />
        <Route path="/dates" element={<DatesPage />} />
        <Route path="/carnet" element={<JournalPage />} />
        <Route path="/defi" element={<ChallengePage />} />
        <Route path="/recherche" element={<SearchPage />} />
        <Route path="/profile/:userId" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
