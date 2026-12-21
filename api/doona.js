import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { handle } from "../server/score.js";

async function verify(token, projectId) {
  const app = getApps()[0] ?? initializeApp({ projectId });
  return getAuth(app).verifyIdToken(token);
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const [status, payload] = await handle(req, process.env, verify, fetch);
  return res.status(status).json(payload);
}
