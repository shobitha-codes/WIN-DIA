// hooks/useAuth.js
// Global auth state using Supabase
// Wrap your app: <AuthProvider>{children}</AuthProvider>
//
// NOTE: `isAdmin` here only controls what the UI shows. Real protection is the
// server: every /api/admin/* route and the /admin layout re-check the role
// from the profiles table.

"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "@/src/frontend/lib/supabase/client";

const AuthContext = createContext(null);

const LOGIN_PATH = "/login";

// Safe JSON reader: returns null instead of throwing on empty or invalid bodies
async function readJson(res) {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [token, setToken]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecked, setAdminChecked] = useState(false);

  const checkAdmin = async (accessToken) => {
    setAdminChecked(false);
    if (!accessToken) {
      setIsAdmin(false);
      setAdminChecked(true);
      return;
    }
    try {
      const res = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${accessToken}` } });
      const data = await readJson(res);
      setIsAdmin(Boolean(data?.user?.role === "admin"));
    } catch {
      setIsAdmin(false);
    } finally {
      setAdminChecked(true);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setToken(session?.access_token ?? null);
      setLoading(false);
      checkAdmin(session?.access_token ?? null);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setToken(session?.access_token ?? null);
      // The role does not change when a token refreshes, and the first session
      // is handled by getSession above. Re-checking on those events made the
      // admin state flicker to "unchecked" in the middle of a session.
      if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
      checkAdmin(session?.access_token ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const login = async (email, password) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await readJson(res);
    if (!data) {
      return { success: false, error: `Login failed (status ${res.status})` };
    }
    if (data.success) {
      if (data.access_token && data.refresh_token) {
        await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      }
    }
    return data;
  };

  const register = async (name, email, password, phone, dob, city, state, gender) => {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, phone, dob, city, state, gender }),
    });
    const data = await readJson(res);
    return data || { success: false, error: `Registration failed (status ${res.status})` };
  };

  const logout = async () => {
    const userId = user?.id;
    await fetch("/api/auth/logout", { method: "POST" });
    await supabase.auth.signOut();
    // Clear cart/wishlist from localStorage to prevent data leaking to next user
    if (userId) {
      localStorage.removeItem(`cartItems_${userId}`);
      localStorage.removeItem(`wishlistItems_${userId}`);
    }
    // Also clear legacy un-keyed entries
    localStorage.removeItem("cartItems");
    localStorage.removeItem("wishlistItems");
    setUser(null);
    setToken(null);
    setIsAdmin(false);
  };

  // Reads the session at call time, so the token is always the freshest one
  // (auto-refreshed by Supabase) and a call made right after page load does not
  // see a stale "no token yet" state. The function identity is stable, so
  // effects that depend on it run once instead of on every token change.
  const authFetch = useCallback(async (url, options = {}) => {
    const { data: { session } } = await supabase.auth.getSession();
    const accessToken = session?.access_token;

    if (!accessToken) {
      if (typeof window !== "undefined") {
        const next = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.href = `${LOGIN_PATH}?next=${next}`;
      }
      throw new Error("Not authenticated");
    }

    return fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...options.headers,
      },
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, authFetch, isAdmin, adminChecked }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}