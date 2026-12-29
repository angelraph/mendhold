import { store } from "./store.js";

export function readSession(req) {
  const token = req.cookies.session;
  const session = store.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) return null;
  return session.user;
}

export function signOut(req) {
  const token = req.cookies.session;
  store.delete(token);
}
