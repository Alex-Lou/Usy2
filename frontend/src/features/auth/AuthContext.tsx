import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiRequest, clearToken, getToken, setToken } from "../../lib/api/client";
import { unsubscribeThisDevice } from "../notifications/push";
import {
  adoptDevice,
  fetchMe,
  isPending,
  login as loginRequest,
  type LoginResponse,
  type PendingLogin,
  type User,
} from "./api";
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

  // On startup, if a token is present, try to resolve the current user.
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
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
      } catch {
        clearToken();
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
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
