import { BACKEND_HTTP } from "./config";

const TOKEN_KEY = "deployvision_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function authHeaders() {
  const t = getToken();
  const h = { "content-type": "application/json" };
  if (t) h.authorization = `Bearer ${t}`;
  return h;
}

export async function register({ username, email, password }) {
  const res = await fetch(`${BACKEND_HTTP}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, email, password })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `register_failed_${res.status}`);
  return body;
}

export async function login({ email, password }) {
  const res = await fetch(`${BACKEND_HTTP}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `login_failed_${res.status}`);
  return body;
}

export async function me() {
  const res = await fetch(`${BACKEND_HTTP}/api/auth/me`, { headers: authHeaders() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `me_failed_${res.status}`);
  return body.user;
}

export async function githubStart() {
  const res = await fetch(`${BACKEND_HTTP}/api/auth/github/start`, { headers: authHeaders() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `github_start_failed_${res.status}`);
  return body.url;
}

export async function listGithubRepos() {
  const res = await fetch(`${BACKEND_HTTP}/api/github/repos`, { headers: authHeaders() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `github_repos_failed_${res.status}`);
  return body.repos || [];
}

export async function createRun({
  projectId,
  projectName,
  repo,
  branch,
  commitSha,
  deployDocker = true,
  deployKubernetes = true,
  simulate = true
} = {}) {
  const res = await fetch(`${BACKEND_HTTP}/api/runs`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      projectId,
      projectName,
      repo,
      branch,
      commitSha,
      deployDocker,
      deployKubernetes,
      simulate
    })
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || `create_run_failed_${res.status}`);
  }
  const body = await res.json();
  return body.run;
}

export async function listProjects() {
  const res = await fetch(`${BACKEND_HTTP}/api/projects?limit=50`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`list_projects_failed_${res.status}`);
  const body = await res.json();
  return body.projects;
}

export async function createProject({ name, repo, branch, deployDocker = true, deployKubernetes = true }) {
  const res = await fetch(`${BACKEND_HTTP}/api/projects`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ name, repo, branch, deployDocker, deployKubernetes })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `create_project_failed_${res.status}`);
  return body.project;
}

export async function deleteProject(projectId) {
  const res = await fetch(`${BACKEND_HTTP}/api/projects/${projectId}`, {
    method: "DELETE",
    headers: authHeaders()
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `delete_project_failed_${res.status}`);
  return true;
}

export async function listRuns() {
  const res = await fetch(`${BACKEND_HTTP}/api/runs?limit=50`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`list_runs_failed_${res.status}`);
  const body = await res.json();
  return body.runs;
}

export async function getRun(runId) {
  const res = await fetch(`${BACKEND_HTTP}/api/runs/${runId}`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`get_run_failed_${res.status}`);
  const body = await res.json();
  return body.run;
}

export async function fetchAnalyticsSummary() {
  const res = await fetch(`${BACKEND_HTTP}/api/analytics/summary`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`analytics_failed_${res.status}`);
  return await res.json();
}
