# Harbormaster

[![CI](https://github.com/thisis-manan/harbormaster/actions/workflows/ci.yml/badge.svg)](https://github.com/thisis-manan/harbormaster/actions/workflows/ci.yml)

A gateway between your apps and LLM providers. Apps get one API key and one URL. Harbormaster decides what each key may use, limits how often, switches provider when one fails, and records what everything costs.

**Stack:** TypeScript, NestJS, PostgreSQL, Redis, MCP SDK, Docker

## Why

When every app calls OpenAI or Anthropic directly, provider keys are scattered, nobody knows the total cost, one buggy app can spend the whole budget, and AI agents can call any tool unchecked.

## How a request flows

```text
App or agent
    │  Authorization: Bearer hm_...
    ▼
1. ApiKeyGuard        Is the key valid? (SHA-256 hash looked up in Postgres)
2. RateLimitGuard     Any requests left this minute? (token bucket in Redis)
3. BudgetGuard        Any money left this month? (chat only)
4. PolicyService      May this key use this model or tool?
5. RouterService      Which provider first, and which one if it fails?
6. UsageInterceptor   Save tokens, cost, latency and an audit entry
    │
    ▼
OpenAI / Anthropic / Gemini, or an MCP tool server
```

## Run it

Needs Docker, and an API key for at least one provider.

```bash
cp .env.example .env        # add OPENAI_API_KEY and/or ANTHROPIC_API_KEY
docker compose up -d --build
```

Create a key. It is shown once, because only its hash is stored:

```bash
curl localhost:3000/v1/keys \
  -H "Authorization: Bearer change-me" -H "Content-Type: application/json" \
  -d '{"name":"my-app","allowedModels":["gpt-4o-mini","claude-opus-5-6"],"allowedTools":["get_weather"],"rateLimitPerMinute":60,"monthlyBudgetUsd":5}'
```

`monthlyBudgetUsd` is optional. Without it, the key has no spending limit.

Use it. The request and response follow OpenAI's format. Add `"stream": true` to stream:

```bash
curl localhost:3000/v1/chat/completions \
  -H "Authorization: Bearer hm_..." -H "Content-Type: application/json" \
  -d '{"model":"cheap","messages":[{"role":"user","content":"Hello"}]}'
```

`model` is `cheap`, `strong`, or the exact name of either model. Set them with `CHEAP_MODEL`, `STRONG_MODEL` and the matching `_PROVIDER` variables, and add prices for new models in `src/usage/pricing.ts`.

For tools, set `MCP_UPSTREAM_URL` and point any MCP client that supports Streamable HTTP at `http://localhost:3000/v1/mcp` with the same `Authorization` header.

## Endpoints

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /v1/chat/completions` | API key | Chat, with optional streaming |
| `POST /v1/mcp` | API key | MCP tools, filtered by the key's allowlist |
| `POST /v1/keys`, `GET /v1/keys`, `POST /v1/keys/:id/revoke` | Admin token | Manage keys |
| `GET /v1/usage?month=2027-01` | Admin token | Requests, tokens and cost per key and model (default: this month, UTC) |
| `GET /health` | None | 200 if Postgres and Redis are up, otherwise 503 |

## Design decisions

- **The rate limiter is one Redis script.** Redis runs it as a single step, so several gateway instances share a limit without letting extra requests through.
- **If Redis is down, requests are refused (503).** Allowing them would mean unlimited spending.
- **A used-up budget returns 402, not 429,** because client libraries retry a 429 automatically. Budgets reset at the start of each month (UTC), and a key with a budget can't use a model that has no listed price.
- **Fallback only happens when another provider could help:** an outage, a provider rate limit, or a bad provider key. A malformed request returns 400 straight away. Fallback never uses a model the key isn't allowed.
- **A stream can't switch provider once it has started,** because the caller already has part of an answer. The gateway waits for the first chunk before sending headers, so early failures still fall back or return a proper status code.
- **If the caller disconnects, the provider call is cancelled,** to stop paying for an answer nobody will read.
- **Tool calls are recorded before they are forwarded,** so none can happen without an audit entry.

## Tests

```bash
npm install
docker compose up -d --wait postgres redis
npm test
```

The tests run the whole gateway against real Postgres and Redis, using the real provider and MCP SDKs. Only the paid provider APIs are replaced, by a local fake server.

## Performance

The gateway adds **under 3 ms** to a typical request (p50), and **under 7 ms** at p95, across five runs.

Measured with `npm run bench` on one Apple Silicon laptop, against a fake provider that answers instantly. The script also prints throughput, which varied too much between runs (about 500 to 1,250 requests/s) to quote as one number.

## Known limitations

- Messages are text only: no images, and no tool calling through the chat endpoint.
- `temperature` is not sent to Anthropic, which no longer accepts it.
- If a caller disconnects from a stream, the saved tokens can be too low. OpenAI only reports them at the end, so they are saved as 0.
- Usage is saved just after the response is sent, so a crash at that moment loses the record.
- A budget can be slightly overspent, because a request's cost is only known once it finishes. Costs missed by the two points above don't count towards it.
- A key's limits can't be edited. Create a new key and revoke the old one.
- There is one shared admin token, with no user accounts.
