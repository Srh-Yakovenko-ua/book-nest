import type { Nullable, UserView } from "@app/shared";

import { create } from "zustand";

export type SessionStatus = "authenticated" | "loading" | "recovering" | SignedOutStatus;

export type UserIdentity = Pick<UserView, "name" | "nickname">;

type AuthState = {
  accessToken: Nullable<string>;
  clearSession: (status?: SignedOutStatus) => void;
  generation: number;
  renewSession: (accessToken: string, user: UserView) => boolean;
  setSession: (accessToken: string, user: UserView) => void;
  setStatus: (status: SessionStatus) => void;
  status: SessionStatus;
  updateUser: (identity: UserIdentity) => void;
  user: Nullable<UserView>;
};

type SignedOutStatus = "expired" | "sign-out-unconfirmed" | "signing-out" | "unauthenticated";

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  clearSession: (status = "unauthenticated") =>
    set((state) => ({
      accessToken: null,
      generation: state.generation + 1,
      status,
      user: null,
    })),
  generation: 0,
  renewSession: (accessToken, user) => {
    const owner = get().user;
    if (owner !== null && owner.id !== user.id) return false;
    set({ accessToken, status: "authenticated", user });
    return true;
  },
  setSession: (accessToken, user) =>
    set((state) => ({
      accessToken,
      generation: state.generation + 1,
      status: "authenticated",
      user,
    })),
  setStatus: (status) => set({ status }),
  status: "loading",
  updateUser: (identity) =>
    set((state) => (state.user === null ? state : { user: { ...state.user, ...identity } })),
  user: null,
}));
