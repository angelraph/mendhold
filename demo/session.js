import { store } from "./store.js";

export function readSession(req) {
  const token = req.cookies.session;
  const session = store.get(token);
  if (!session) return null;
  return session.user;
}

export function signOut(req) {
  const token = req.cookies.session;
  return store.delete(token);
}
