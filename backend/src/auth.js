import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev-only-change-me-deployvision";
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || "7d";
const CI_API_KEY = process.env.CI_API_KEY || "";
export const CI_USER_ID = process.env.CI_USER_ID || "";

function readCiApiKey(req) {
  const header = req.headers["x-deployvision-key"];
  if (typeof header === "string" && header.trim()) return header.trim();
  const auth = req.headers.authorization || "";
  const match = auth.match(/^ApiKey\s+(.+)$/i);
  return match?.[1]?.trim() || "";
}

export function signUserToken(user) {
  return jwt.sign(
    { sub: String(user._id), username: user.username, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );
}

export function verifyUserToken(token) {
  if (!token || typeof token !== "string") return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1];
  const payload = verifyUserToken(token);
  if (!payload?.sub) {
    return res.status(401).json({ error: "unauthorized" });
  }
  req.user = { id: payload.sub, username: payload.username, email: payload.email };
  req.ciAuth = false;
  next();
}

/** Accepts Bearer JWT or `X-DeployVision-Key` / `Authorization: ApiKey <key>`. */
export function authOrCiMiddleware(req, res, next) {
  const apiKey = readCiApiKey(req);
  if (CI_API_KEY && apiKey && apiKey === CI_API_KEY) {
    req.ciAuth = true;
    if (CI_USER_ID) {
      req.user = { id: CI_USER_ID, username: "ci", email: "ci@deployvision.local" };
    }
    return next();
  }
  return authMiddleware(req, res, next);
}
