## Mini DevOps Control Center (Real-Time Deployment Visualizer)

Single dashboard for **live CI/CD stages**, **Kubernetes-style pod health**, **streaming logs**, and **basic infra metrics**.

This repo ships with a **simulator** so you can run it locally right away. Later you can replace the simulator by posting real events from Jenkins/GitHub Actions/Kubernetes.

### What’s included

- **Frontend**: React + Vite + Tailwind + Socket.IO client
- **Backend**: Node.js (Express) + Socket.IO (WebSockets) + REST endpoints
- **Infra templates**: `Jenkinsfile`, GitHub Actions workflow, Dockerfiles, Kubernetes manifests, Prometheus/Grafana placeholders

### Quickstart (local)

Prereqs: Node.js 18+ and npm. You also need **MongoDB** (recommended: Docker).

#### Windows PowerShell note

If `npm` fails with `running scripts is disabled`, run this once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Then open a **new** terminal and try again. (Alternatively, use **Command Prompt** instead of PowerShell.)

Start MongoDB (recommended):

```bash
docker compose up -d mongodb
```

```bash
cd backend
npm install
npm run dev
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the frontend URL shown in the terminal (usually `http://localhost:5173`).

#### Port already in use (EADDRINUSE)

If the backend says `EADDRINUSE :::4000`, free the port:

```powershell
netstat -ano | findstr :4000
Stop-Process -Id <PID> -Force
```

### Backend API

- **WebSocket**: `ws://localhost:4000` (Socket.IO)
- **Health**: `GET http://localhost:4000/health`
- **Create a pipeline run**: `POST http://localhost:4000/api/runs`
- **Post an event**: `POST http://localhost:4000/api/events`

### Project structure

```
DevOps/
  backend/
  frontend/
  docker/
  kubernetes/
  jenkins/
  monitoring/
  .github/workflows/
```

### Next steps (real integrations)

- Jenkins: call `POST /api/events` from pipeline stages
- GitHub Actions: post build/test results on completion
- Kubernetes: watch pods via `kube-state-metrics` + Prometheus, or the K8s API
- Logs: forward via Elastic/Fluent Bit; stream via a log WebSocket channel

