# Harbormaster: AI + MCP Gateway

A gateway between apps and LLMs. Handles API keys, rate limits, model routing, MCP tool permissions and cost tracking in one place.

**Stack:** TypeScript, **NestJS**, PostgreSQL, Redis, MCP TypeScript SDK, Docker

| Harbormaster piece | NestJS feature |
|---|---|
| API-key auth | Guard |
| Rate limiting | Guard (Redis token bucket) |
| Cost / latency logging | Interceptor |
| Request validation | Pipes + DTOs |
| Provider adapters (OpenAI, Anthropic…) | Providers + dependency injection |
| Auth, keys, routing, MCP, usage | One module each |

Streaming (SSE): plan a day for proxying streamed responses; drop to the raw response object where needed.

## Problem

When many apps call LLMs directly, each one manages its own provider keys, nobody knows the total cost, one buggy app can use up the budget, and AI agents can call tools without anyone checking.

## Architecture

```text
App / Agent
    │  (OpenAI-compatible request, or MCP tool call)
    ▼
Harbormaster
    ├─ Auth           API key lookup (hashed, Postgres)
    ├─ Rate limit     Token bucket per key (Redis)
    ├─ Policy         Is this key allowed this model / this tool?
    ├─ Router         Choose model: cheap vs. strong, fallback on provider error
    └─ Logging        Tokens, cost, latency, trace
    │
    ▼
LLM provider / MCP tool server
```

## Minimum to ship

- [ ] OpenAI-compatible `/v1/chat/completions` endpoint (with streaming)
- [ ] API key create / revoke, stored hashed
- [ ] Per-key rate limiting (token bucket in Redis)
- [ ] Routing between 2 models with fallback when a provider fails
- [ ] MCP proxy: per-key allowlist of tools; blocked calls rejected and logged
- [ ] Token counting and cost per request, stored per key
- [ ] Audit log of requests and tool calls
- [ ] Docker Compose setup (gateway + Postgres + Redis)

## Stretch (cut first if behind)

- [ ] Prompt versioning
- [ ] Request replay
- [ ] Evaluation datasets
- [ ] Usage dashboard
- [ ] OpenTelemetry traces → Jaeger

## Interview questions to be ready for

- Token bucket vs. sliding window rate limiting. Why pick one?
- How does rate limiting stay correct across several gateway instances?
- How do you proxy a streaming response without buffering all of it?
- How would you stop one tenant from affecting others?
- What happens if Redis goes down: fail open or fail closed?

## Numbers to measure for the resume

- Added latency at p50 / p95 (gateway overhead)
- Requests per second sustained
- Share of requests routed to the cheaper model, and the cost saved
