import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getToken, login as apiLogin, me as apiMe, register as apiRegister, setToken } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const t = getToken();
    if (!t) {
      setUser(null);
      setReady(true);
      return;
    }
    try {
      const u = await apiMe();
      setUser(u);
    } catch {
      setToken("");
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const register = useCallback(async (payload) => {
    const body = await apiRegister(payload);
    setToken(body.token);
    setUser(body.user);
    return body;
  }, []);

  const login = useCallback(async (payload) => {
    const body = await apiLogin(payload);
    setToken(body.token);
    setUser(body.user);
    return body;
  }, []);

  const logout = useCallback(() => {
    setToken("");
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      isAuthed: Boolean(user),
      register,
      login,
      logout,
      refresh
    }),
    [user, ready, register, login, logout, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
