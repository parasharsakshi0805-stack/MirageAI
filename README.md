# Mirage

Mirage is an AI-driven SSH honeypot and live monitoring dashboard built with MongoDB, Express, React, and Node.js. It presents a simulated Ubuntu 22.04 LTS server on SSH port `2222`, records attacker sessions in real time, maps commands to MITRE ATT&CK techniques, extracts network indicators, and profiles each session on disconnect.

## Prerequisites

- Node.js 20 or newer
- Docker and Docker Compose (for local MongoDB) or a MongoDB connection string
- Optional: a Groq API key for LLM command simulation, classification, and profiling (Mirage starts and falls back to `bash: <cmd>: command not found` and the rule table when `GROQ_API_KEY` is omitted)

## 1. Install dependencies

```bash
cd server
npm install

cd ../client
npm install
```

## 2. Configure environment variables

Copy the example file and edit `server/.env`:

```bash
cp server/.env.example server/.env
```

Environment variables in `server/.env`:

| Variable | Description | Default |
| --- | --- | --- |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/mirage` |
| `GROQ_API_KEY` | Groq API key (optional; enables LLM simulation, classification, and profiling) | empty |
| `GROQ_SIM_MODEL` | Groq model name used by the terminal simulator and session profiler | `llama-3.1-8b-instant` |
| `GROQ_CLASSIFY_MODEL` | Groq model name used by the ATT&CK technique classifier | `llama-3.1-8b-instant` |
| `DASHBOARD_TOKEN` | Shared token required in `x-dashboard-token` and the dashboard Gate | `mirage-dev-token` |
| `SSH_PORT` | Port for the SSH honeypot (never set to `22`) | `2222` |
| `HTTP_PORT` | Port for the Express API and Socket.io server | `4000` |
| `CLIENT_ORIGIN` | Allowed CORS origin for the React client | `http://localhost:5173` |

## 3. Start MongoDB

From the repository root:

```bash
docker compose up -d
```

## 4. Run the server

```bash
cd server
npm start
```

The server listens on `http://localhost:4000` (API and Socket.io) and `0.0.0.0:2222` (SSH honeypot). On first start, an ed25519 host key is generated and saved to `server/.keys/host_ed25519.key`.

## 5. Run the client

In a separate terminal:

```bash
cd client
npm run dev
```

Open `http://localhost:5173` and enter the `DASHBOARD_TOKEN` configured in `server/.env`.

## 6. Run the demo attacker

With the server running, simulate an attacker session over SSH:

```bash
cd server
npm run demo
```

You can also connect manually with any OpenSSH client:

```bash
ssh root@localhost -p 2222
```

The first password attempt is recorded and rejected; the second password attempt is accepted with any credentials.

## Safety guarantees

- Attacker input is never passed to `child_process`, `eval`, `Function`, or the host filesystem.
- Network tools (`wget`, `curl`, `nc`, `ssh`, `ftp`, `git`, `pip`, `npm`) never make outbound network connections; indicators are extracted via regular expressions.
- Enforced limits: 15-minute maximum session, 200 commands per session, 1024 characters per input line, 20 concurrent sessions total, and 3 concurrent sessions per source IP.
