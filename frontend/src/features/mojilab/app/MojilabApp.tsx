import { Navigate, useNavigate } from "react-router-dom";
import { isCapacitorApp, leaveApp } from "../../../lib/native";
import { useAuth } from "../../auth/useAuth";
import { useMessageColors } from "../../messages/messageColors";
import { useMessagesLook } from "../../messages/useMessagesLook";
import { MOJILAB_READY } from "../hint";
import MojilabScreen from "../MojilabScreen";

/**
 * (⚗) Mojilab on its own (/mojilab, the page the Mojilab app opens on: capacitor.config.ts): the same
 * workshop as in MemoChat, in my MemoChat colours, signed in by ProtectedRoute (WuOS fills the login).
 * Nothing is sent from here: what is made goes to my account (store.ts), to be sent from MemoChat.
 * « ‹ » leaves the app (on the website: MemoChat).
 */
export function MojilabApp() {
  useMessagesLook();
  const { user } = useAuth();
  useMessageColors(user?.id);
  const navigate = useNavigate();
  if (!MOJILAB_READY) return <Navigate to="/messages" replace />;
  return (
    <div className="msg-app">
      <MojilabScreen userId={user?.id} onBack={isCapacitorApp() ? leaveApp : () => navigate("/messages")} />
    </div>
  );
}
