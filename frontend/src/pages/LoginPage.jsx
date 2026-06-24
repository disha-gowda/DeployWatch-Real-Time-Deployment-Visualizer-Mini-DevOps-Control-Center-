import { Link, Navigate, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../AuthContext.jsx";

export default function LoginPage() {
  const { login, isAuthed, ready } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login({ email, password });
      navigate("/", { replace: true });
    } catch (err) {
      setError(err?.message || "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  if (ready && isAuthed) return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900/70 p-8 ring-1 ring-white/10">
        <div className="mb-6">
          <div className="text-xl font-semibold">DeployVision</div>
          <div className="mt-1 text-sm text-slate-400">Sign in to your account</div>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-400">Email</label>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border-0 bg-slate-950 px-3 py-2 text-sm text-slate-100 ring-1 ring-white/10 focus:ring-2 focus:ring-sky-500/50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border-0 bg-slate-950 px-3 py-2 text-sm text-slate-100 ring-1 ring-white/10 focus:ring-2 focus:ring-sky-500/50"
            />
          </div>
          {error ? (
            <div className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-200 ring-1 ring-rose-500/20">{error}</div>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-sky-500/20 py-2.5 text-sm font-semibold text-sky-100 ring-1 ring-sky-500/40 hover:bg-sky-500/25 disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-slate-400">
          No account?{" "}
          <Link to="/register" className="font-medium text-sky-300 hover:text-sky-200">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
