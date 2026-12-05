import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, apiRequest, clearToken, getToken, keepConnectionFresh, setRenewer, setToken, type Renewal } from "../../lib/api/client";
import { unsubscribeThisDevice } from "../notifications/push";
import {
  adoptDevice,
  fetchMe,
  isPending,
  login as loginRequest,
  renewLogin,
  type LoginResponse,
  type PendingLogin,
  type User,
} from "./api";

/** Waits before trying again (2 s, 4 s, 8 s, then every 15 s), or until the network comes back. */
function retryLater(attempt: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", done);
      resolve();
    };
    const timer = window.setTimeout(done, Math.min(15_000, 2000 * 2 ** attempt));
    window.addEventListener("online", done);
  });
}
import { rememberInWuos } from "../../lib/wuos";
import { appName, deviceSecret, rememberDevice } from "./device";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  /** Logged in at once on a trusted device; elsewhere, the number to show while waiting for a yes. */
  login: (username: string, password: string) => Promise<PendingLogin | null>;
  /** The yes came (see DeviceWait): this device is trusted from now on, and logged in. */
  completeLogin: (response: LoginResponse, secret: string) => void;
  logout: () => void;
  updateCompanion: (species: string) => void;
  refreshUser: () => Promise<void>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // A trusted device renews its connection by itself (like any app that keeps you logged in): the
  // password is asked only when the server refuses (logged out everywhere, device removed, new
  // password, 90 days unopened). Offline or the server away: nothing changes, it tries again later.
  useEffect(() => {
    setRenewer(async (): Promise<Renewal> => {
      const secret = deviceSecret();
      if (!secret || !getToken()) return "later"; // from before trusted devices: adopted at the start instead
      try {
        setToken((await renewLogin(secret)).token);
        return "renewed";
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          clearToken();
          setUser(null);
          return "refused";
        }
        return "later";
      }
    });
    // Back on screen after a while: renewed ahead if it is getting old.
    const onVisible = () => document.visibilityState === "visible" && getToken() && void keepConnectionFresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      setRenewer(null);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // On startup, if a token is present, try to resolve the current user. Only a refusal (after a
  // renewal was tried) logs out: no network or the server restarting just means trying again.
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      for (let attempt = 0; !cancelled; attempt++) {
        try {
          await keepConnectionFresh();
          const me = await fetchMe();
          if (!cancelled) {
            setUser(me);
          }
          // Logged in from before trusted devices: this device becomes one (once, quietly).
          if (!deviceSecret()) {
            adoptDevice(await appName())
              .then((adopted) => {
                rememberDevice(adopted.device);
                setToken(adopted.token);
              })
              .catch(() => {
                /* already trusted, or offline: asked again at the next start */
              });
          }
          break;
        } catch (e) {
          if (!getToken()) break; // the renewal was refused: the password
          if (e instanceof ApiError && e.status === 401) {
            clearToken(); // refused even renewed
            break;
          }
          await retryLater(attempt); // offline, or the server away a moment (a new version)
        }
      }
      if (!cancelled) {
        setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const response = await loginRequest(username, password, deviceSecret(), await appName());
    void rememberInWuos(username, password); // the server took this password (in, or a device to approve)
    if (isPending(response)) return response;
    if (response.device) rememberDevice(response.device); // trusted just now: recognised next time
    setToken(response.token);
    setUser(response.user);
    return null;
  }, []);

  const completeLogin = useCallback((response: LoginResponse, secret: string) => {
    rememberDevice(secret);
    setToken(response.token);
    setUser(response.user);
  }, []);

  const logout = useCallback(() => {
    void unsubscribeThisDevice(); // no more notifications for this account here
    clearToken();
    setUser(null);
  }, []);

  // Optimistic local update + persist to the server so the partner sees it too.
  const updateCompanion = useCallback((companion: string) => {
    setUser((u) => (u ? { ...u, companion } : u));
    apiRequest("/api/profiles/me/companion", { method: "PUT", body: { companion } }).catch(() => {
      /* keep optimistic value; will reconcile on next load */
    });
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      setUser(await fetchMe());
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, completeLogin, logout, updateCompanion, refreshUser }),
    [user, loading, login, completeLogin, logout, updateCompanion, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
