import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import api from "../services/api.js";

// "Remember me": ticked → saved on this device; unticked → cleared when the browser closes
const REMEMBER_KEY = "trackeet_remember";
export const setRememberMe = (on) => {
  try {
    localStorage.setItem(REMEMBER_KEY, on ? "1" : "0");
  } catch {}
};
const rememberOn = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) !== "0";
  } catch {
    return true;
  }
};
const authStorage = {
  getItem: (name) => {
    try {
      return sessionStorage.getItem(name) ?? localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      if (rememberOn()) {
        localStorage.setItem(name, value);
        sessionStorage.removeItem(name);
      } else {
        sessionStorage.setItem(name, value);
        localStorage.removeItem(name);
      }
    } catch {}
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
      sessionStorage.removeItem(name);
    } catch {}
  },
};

const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isLoading: false,

      setUser: (user) => set({ user }),
      setToken: (token) => set({ token }),

      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const res = await api.post("/auth/login", { email, password });
          // 2FA required — don't set user yet
          if (res.data.requires2FA) {
            set({ isLoading: false });
            return { requires2FA: true, userId: res.data.userId };
          }
          const { token, user } = res.data;
          api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
          set({ token, user, isLoading: false });
          return { success: true, user };
        } catch (err) {
          set({ isLoading: false });
          throw new Error(err.response?.data?.message || "Login failed");
        }
      },

      register: async (data) => {
        set({ isLoading: true });
        try {
          const res = await api.post("/auth/register", data);
          set({ isLoading: false });
          return { success: true, email: res.data.email };
        } catch (err) {
          set({ isLoading: false });
          throw new Error(err.response?.data?.message || "Registration failed");
        }
      },

      logout: () => {
        delete api.defaults.headers.common["Authorization"];
        set({ user: null, token: null });
        window.location.href = "/login";
      },

      updateUser: (updates) => set({ user: { ...get().user, ...updates } }),

      refreshUser: async () => {
        try {
          const [me, ctx] = await Promise.all([api.get("/auth/me"), api.get("/team/context")]);
          let user = me.data.user;
          if (ctx.data.isTeamMember) {
            const { _id, firstName, lastName, ...business } = ctx.data.owner;
            user = { ...user, ...business, teamRole: ctx.data.role };
          }
          set({ user });
        } catch {}
      },

      initAuth: () => {
        const { token } = get();
        if (token)
          api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      },
    }),
    {
      name: "trackeet-auth",
      storage: createJSONStorage(() => authStorage),
      partialize: (s) => ({ user: s.user, token: s.token }),
    },
  ),
);

export default useAuthStore;
