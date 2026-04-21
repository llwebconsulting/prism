# OpenAPI Explorer — Project Plan & Architecture Decision Records

## Project Overview

**Name:** `openapi-explorer`
**Purpose:** A beautiful, AI-powered OpenAPI documentation explorer with natural language search. Users bring their own LLM API keys. No backend required for V1.
**License:** MIT
**Deployment Target (V1):** Static site (GitHub Pages / Vercel / Netlify)
**Deployment Target (V2):** Rails Engine gem

---

## ADR-001: Client-Side Only Architecture (V1)

**Status:** Accepted

**Context:**
We want an open source tool with no operational burden on contributors or users. A backend would require hosting, auth, and key management — all unnecessary complexity for V1.

**Decision:**
V1 is a fully client-side Vue 3 application. There is no server. All LLM API calls are made directly from the browser to the chosen provider's API.

**Consequences:**
- Zero infrastructure to operate or maintain
- Deployable as a static site to GitHub Pages with a single `npm run build`
- API keys are stored in `localStorage` only — they never leave the user's browser
- CORS limitations mean spec URL fetching may be blocked for some hosts (see ADR-004)

---

## ADR-002: Bring Your Own Key (BYOK) Model

**Status:** Accepted

**Context:**
We do not want to operate a proxy or incur LLM API costs on behalf of users. This is an open source tool, not a SaaS product.

**Decision:**
Users supply their own API key for their chosen LLM provider via a settings panel in the UI. Keys are stored in `localStorage` and used directly in client-side API calls. Keys are never transmitted anywhere except the chosen provider's API endpoint.

**Consequences:**
- No cost to operate the project
- Users are in full control of their own API spend
- Naturally supports multiple providers without coupling to any one
- Security model is transparent and simple — no server ever sees the key

---

## ADR-003: Provider Adapter Pattern

**Status:** Accepted

**Context:**
Different users will prefer different LLM providers (OpenAI, Anthropic, Ollama, etc.). We should not couple core functionality to any one provider.

**Decision:**
Define a `LLMProvider` interface with two methods: `embed(text): Promise<number[]>` and `complete(messages, context): Promise<string>`. All provider-specific logic lives in concrete adapter classes. The settings panel allows the user to select a provider and supply a key.

**Interface:**
```typescript
interface LLMProvider {
  embed(text: string): Promise<number[]>
  complete(messages: Message[], context: string): Promise<string>
}
```

**Initial Implementations:**
- `OpenAIProvider` — `text-embedding-3-small` + `gpt-4o`
- `AnthropicProvider` — Voyage embeddings + Claude
- `OllamaProvider` — local models, no key required

**Consequences:**
- New providers can be added without touching core search or RAG logic
- Ollama support enables fully air-gapped usage, appealing to security-conscious users
- Slightly more abstraction to maintain, but the interface is small and stable

---

## ADR-004: CORS Mitigation Strategy

**Status:** Accepted

**Context:**
Fetching an OpenAPI spec from a live URL directly from the browser will be blocked by CORS for most APIs. We need a pragmatic mitigation that doesn't require a mandatory backend.

**Decision:**
- **Primary input method:** File upload or paste of raw YAML/JSON spec content. This is the recommended path and sidesteps CORS entirely.
- **Secondary input method:** URL fetch, with a clear warning that CORS may block it.
- **Optional escape hatch:** Document a one-liner Cloudflare Worker proxy for users who need URL-based loading. This is not part of the core app.

**Consequences:**
- File upload/paste covers the majority of real use cases cleanly
- URL fetching is a convenience feature, not a core dependency
- No mandatory infrastructure

---

## ADR-005: In-Memory Vector Store

**Status:** Accepted

**Context:**
Without a backend, we cannot use `pgvector` or a hosted vector database. We need an embedding storage and search strategy that works entirely in the browser.

**Decision:**
- At spec load time, each endpoint is chunked (path + method + summary + parameters + response schemas) and embedded via the configured provider
- Vectors are stored in a plain JavaScript array in memory
- Search uses cosine similarity computed in the browser
- Embeddings are cached in `IndexedDB` keyed by a hash of the spec content, so re-loading the same spec skips re-embedding

**Consequences:**
- Works for typical API specs (50–300 endpoints) with no perceptible latency
- No persistence infrastructure required
- Cache invalidates automatically when spec content changes

---

## ADR-006: V2 Rails Engine (Planned)

**Status:** Proposed — not yet implemented

**Context:**
Rails applications that generate OpenAPI specs (via `rswag` or similar) would benefit from mounting this explorer directly in the app at a route like `/api-docs`.

**Decision:**
After V1 is stable, package the compiled Vue app as a Rails Engine gem. The engine will:
- Serve compiled assets from `app/assets`
- Auto-detect the spec from `Rails.application.config` or a configurable path
- Offer an optional server-side proxy for LLM calls (so keys can live in `Rails.application.credentials` instead of the browser)

**Configuration sketch:**
```ruby
# config/initializers/openapi_explorer.rb
OpenApiExplorer.configure do |config|
  config.spec_path       = "public/api-docs/v1.yaml"
  config.llm_provider    = :anthropic          # or :openai, :ollama
  config.api_key_source  = :credentials        # or :client_side
  config.mount_path      = "/api-docs"
end
```

**Key seam:**
The LLM adapter layer in V1 must be written without browser-only assumptions so it can be mirrored server-side in V2.

**Consequences:**
- Zero-config Rails integration for the common case
- Key management can move server-side for team/internal deployments
- V1 standalone app and V2 gem share design language and core logic

---

## Tech Stack

| Concern | Choice | Rationale |
|---|---|---|
| Framework | Vue 3 (Composition API) | Team familiarity; SFCs are a natural fit for component-heavy UI |
| Build tool | Vite | Fast, first-class Vue support |
| State management | Pinia | Ergonomic, idiomatic Vue 3 |
| Styling | Tailwind CSS | Utility-first, easy to keep consistent |
| Component library | PrimeVue or Radix Vue | TBD — evaluate in spike |
| Syntax highlighting | Shiki | Accurate, beautiful, supports YAML/JSON/HTTP |
| OpenAPI parsing | `openapi3-ts` or hand-rolled | TBD in spike |
| Vector math | Plain JS (no lib needed) | Cosine similarity is trivial to implement |
| Embedding cache | IndexedDB via `idb` | Lightweight wrapper, good API |
| Testing | Vitest + Vue Test Utils | Native Vite integration |
| Deployment | GitHub Pages via Actions | Zero cost, automatic on merge to main |

---

## Repository Structure

```
openapi-explorer/
├── .github/
│   └── workflows/
│       └── deploy.yml          # Build and deploy to GitHub Pages
├── src/
│   ├── providers/
│   │   ├── types.ts            # LLMProvider interface + Message type
│   │   ├── openai.ts           # OpenAI adapter
│   │   ├── anthropic.ts        # Anthropic adapter
│   │   └── ollama.ts           # Ollama adapter
│   ├── lib/
│   │   ├── spec-parser.ts      # OpenAPI YAML/JSON → internal EndpointModel[]
│   │   ├── chunker.ts          # EndpointModel → embeddable text chunks
│   │   ├── embeddings.ts       # Chunk → vector, IndexedDB cache
│   │   ├── search.ts           # Cosine similarity, top-N retrieval
│   │   └── rag.ts              # Assemble context + call LLM complete()
│   ├── stores/
│   │   ├── spec.ts             # Loaded spec, parsed endpoints
│   │   ├── settings.ts         # Provider choice, API key
│   │   └── search.ts           # Query, results, conversation history
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppShell.vue
│   │   │   ├── Sidebar.vue
│   │   │   └── TopBar.vue
│   │   ├── spec/
│   │   │   ├── EndpointCard.vue
│   │   │   ├── SchemaRenderer.vue
│   │   │   ├── ParameterTable.vue
│   │   │   ├── ResponsePanel.vue
│   │   │   └── TryItPanel.vue
│   │   ├── search/
│   │   │   ├── SearchBar.vue
│   │   │   ├── SearchResults.vue
│   │   │   └── ConversationPanel.vue
│   │   └── settings/
│   │       └── SettingsModal.vue
│   ├── App.vue
│   └── main.ts
├── public/
│   └── example-spec.yaml       # Bundled example for first-run experience
├── docs/
│   ├── adr/
│   │   ├── ADR-001-client-side-architecture.md
│   │   ├── ADR-002-byok-model.md
│   │   ├── ADR-003-provider-adapter-pattern.md
│   │   ├── ADR-004-cors-mitigation.md
│   │   ├── ADR-005-in-memory-vector-store.md
│   │   └── ADR-006-rails-engine-v2.md
│   └── contributing.md
├── tests/
│   ├── lib/
│   └── components/
├── index.html
├── vite.config.ts
├── tailwind.config.ts
├── package.json
└── README.md
```

---

## Milestones & Issues

---

### Milestone 1: Project Foundation
*Goal: Working skeleton, CI, and tooling in place.*

#### Issue 1.1 — Scaffold Vue 3 + Vite project
**Labels:** `setup`
- Init project with `npm create vite@latest` using Vue + TypeScript template
- Install and configure Tailwind CSS
- Install and configure Pinia
- Set up Vitest
- Configure path aliases (`@/` → `src/`)
- Confirm `npm run dev`, `npm run build`, `npm run test` all pass on a clean clone

#### Issue 1.2 — GitHub Actions deploy pipeline
**Labels:** `setup`, `devops`
- Add `.github/workflows/deploy.yml`
- On push to `main`: run `npm run build`, deploy `dist/` to GitHub Pages
- Confirm live URL resolves after first merge

#### Issue 1.3 — ADR documents
**Labels:** `documentation`
- Create `docs/adr/` directory
- Write individual ADR markdown files for ADR-001 through ADR-006 as captured in this plan
- Link ADRs from README

#### Issue 1.4 — Evaluate and select component library
**Labels:** `spike`, `frontend`
- Spike PrimeVue vs Radix Vue for: accessibility, Tailwind compatibility, bundle size, and API ergonomics
- Document recommendation in a short spike notes file
- Install chosen library and confirm it renders a basic component

---

### Milestone 2: OpenAPI Spec Ingestion
*Goal: App can accept a spec and produce a usable internal model.*

#### Issue 2.1 — Define internal data model
**Labels:** `core`
- Define TypeScript types: `ParsedSpec`, `EndpointModel`, `ParameterModel`, `ResponseModel`, `SchemaModel`
- These types are the contract between the parser and the UI — get them right before building either
- Write types to `src/lib/spec-parser.ts`

#### Issue 2.2 — Implement OpenAPI spec parser
**Labels:** `core`
- Accepts raw YAML or JSON string
- Resolves `$ref` references
- Outputs `ParsedSpec` containing `EndpointModel[]`
- Handles OpenAPI 3.0.x; note 3.1.x differences for later
- Unit tests covering: basic spec, `$ref` resolution, missing fields, malformed input

#### Issue 2.3 — Spec ingestion UI
**Labels:** `frontend`
- File upload input (drag and drop + click)
- Paste raw YAML/JSON textarea
- URL fetch input with CORS warning
- On successful parse: store in `spec` Pinia store, route to explorer view
- On error: clear inline error message

#### Issue 2.4 — Spec Pinia store
**Labels:** `core`, `state`
- State: `rawSpec`, `parsedSpec`, `loadingState`, `error`
- Actions: `loadFromFile`, `loadFromText`, `loadFromUrl`, `clearSpec`
- Getters: `endpointsByTag`, `allTags`, `endpointCount`

---

### Milestone 3: Core Explorer UI
*Goal: A beautiful, readable, navigable documentation view — no AI yet.*

#### Issue 3.1 — App shell and layout
**Labels:** `frontend`
- `AppShell.vue`: three-column layout — sidebar, main content, optional detail panel
- Responsive: sidebar collapses to drawer on narrow viewports
- Dark mode support via Tailwind `dark:` classes and a toggle

#### Issue 3.2 — Sidebar navigation
**Labels:** `frontend`
- Grouped by OpenAPI tags
- Collapsible tag sections
- Each endpoint shows method badge (colored by HTTP verb) + path
- Active endpoint highlighted
- Filter/search box to narrow endpoints by path or summary (client-side, no AI)

#### Issue 3.3 — Endpoint card
**Labels:** `frontend`
- Method + path heading
- Summary and description (render markdown)
- Parameters table: name, location (path/query/header), type, required, description
- Request body schema
- Responses section: status code, description, schema per response
- All schema rendering via `SchemaRenderer.vue`

#### Issue 3.4 — Schema renderer component
**Labels:** `frontend`
- Recursive component for nested OpenAPI schema objects
- Show type, format, required fields, enum values, descriptions
- Expand/collapse for nested objects and arrays
- Distinguish `object`, `array`, `primitive`, `oneOf/anyOf/allOf`

#### Issue 3.5 — Syntax highlighting
**Labels:** `frontend`
- Install and configure Shiki
- Highlight JSON and YAML in schema examples and request/response bodies
- Highlight HTTP snippets

#### Issue 3.6 — "Try It" panel
**Labels:** `frontend`
- Slide-in panel per endpoint
- Auto-populate path, query, and header parameter fields from schema
- Request body editor (JSON textarea with syntax highlighting)
- Auth header input (Bearer token / API key)
- Execute button: fires `fetch()` from the browser
- Renders response: status, headers, body (syntax highlighted)
- Warning banner: "Requests are made from your browser. CORS must be configured on the target server."

---

### Milestone 4: Provider Adapter Layer
*Goal: Pluggable LLM support with a clean interface.*

#### Issue 4.1 — Define LLMProvider interface
**Labels:** `core`, `ai`
- `src/providers/types.ts`
- `LLMProvider` interface: `embed(text): Promise<number[]>`, `complete(messages, context): Promise<string>`
- `Message` type: `{ role: 'user' | 'assistant' | 'system', content: string }`
- `ProviderConfig` type: `{ provider: ProviderName, apiKey?: string, baseUrl?: string }`

#### Issue 4.2 — OpenAI provider adapter
**Labels:** `ai`
- Implements `LLMProvider`
- `embed`: calls `text-embedding-3-small`
- `complete`: calls `gpt-4o` with system prompt + context
- Handles API errors gracefully with typed error responses

#### Issue 4.3 — Anthropic provider adapter
**Labels:** `ai`
- Implements `LLMProvider`
- `embed`: calls Voyage API (`voyage-3`)
- `complete`: calls `claude-sonnet-4-20250514`
- Handles API errors gracefully

#### Issue 4.4 — Ollama provider adapter
**Labels:** `ai`
- Implements `LLMProvider`
- Configurable `baseUrl` (default: `http://localhost:11434`)
- No API key required
- `embed`: uses `nomic-embed-text` or user-configured model
- `complete`: uses `llama3` or user-configured model
- Note in UI: requires Ollama running locally with CORS headers enabled

#### Issue 4.5 — Settings Pinia store
**Labels:** `core`, `state`
- State: `selectedProvider`, `apiKey`, `ollamaBaseUrl`, `ollamaEmbedModel`, `ollamaCompleteModel`
- Persisted to `localStorage` (use `pinia-plugin-persistedstate`)
- Action: `getProvider(): LLMProvider` — factory that returns the configured adapter instance

#### Issue 4.6 — Settings modal UI
**Labels:** `frontend`
- Provider selector dropdown
- Conditional fields based on provider: API key input, Ollama URL and model inputs
- Key input is a password field; show/hide toggle
- "Test connection" button: makes a minimal API call to validate the key/config
- Clear warning: "Your API key is stored in your browser's localStorage only and is never sent to any server except the provider you select."

---

### Milestone 5: AI Search & RAG
*Goal: Users can ask natural language questions and get accurate answers about the API.*

#### Issue 5.1 — Endpoint chunker
**Labels:** `core`, `ai`
- `src/lib/chunker.ts`
- Takes `EndpointModel`, produces one or more `TextChunk` objects
- Each chunk contains: embeddable text (method + path + summary + parameter names + response descriptions), plus metadata (endpointId, tag)
- Design chunk size to balance recall vs. embedding cost

#### Issue 5.2 — Embedding pipeline with IndexedDB cache
**Labels:** `core`, `ai`
- `src/lib/embeddings.ts`
- On spec load: hash spec content (SHA-256 via Web Crypto API)
- Check IndexedDB for cached vectors matching that hash
- If cache miss: embed all chunks via configured provider, store in IndexedDB
- Returns `EmbeddedChunk[]`: `{ chunk: TextChunk, vector: number[] }`
- Progress indicator: "Embedding X endpoints..." — this may take a moment for large specs

#### Issue 5.3 — Cosine similarity search
**Labels:** `core`, `ai`
- `src/lib/search.ts`
- `cosineSimilarity(a: number[], b: number[]): number`
- `topN(query: number[], embedded: EmbeddedChunk[], n: number): EmbeddedChunk[]`
- Returns ranked results with scores

#### Issue 5.4 — RAG context assembly and LLM completion
**Labels:** `core`, `ai`
- `src/lib/rag.ts`
- Takes user query string
- Embeds query via provider
- Retrieves top-N relevant chunks
- Assembles system prompt: role, instructions for answering API questions, injected spec context
- Calls `provider.complete()` and returns response
- Preserves conversation history for follow-up questions

#### Issue 5.5 — Search Pinia store
**Labels:** `state`, `ai`
- State: `query`, `results`, `conversationHistory`, `isSearching`, `isEmbedding`, `embeddingProgress`
- Actions: `submitQuery`, `clearConversation`
- Getters: `hasResults`, `isReady` (spec loaded + embeddings complete)

#### Issue 5.6 — Search bar component
**Labels:** `frontend`, `ai`
- Prominent search input at top of UI
- Placeholder: "Ask anything about this API..."
- Keyboard shortcut: `Cmd+K` / `Ctrl+K` to focus
- Shows embedding progress bar on first spec load
- Disabled with tooltip if no spec loaded or provider not configured

#### Issue 5.7 — Search results and conversation UI
**Labels:** `frontend`, `ai`
- AI answer rendered above results (markdown rendered)
- Below answer: list of relevant endpoints the answer was derived from, each linkable to the endpoint card
- Conversation history: previous questions and answers shown above current input
- "Clear conversation" button
- Source attribution: show which endpoints were used as context for each answer

---

### Milestone 6: Polish & Documentation
*Goal: Project is ready for public release.*

#### Issue 6.1 — First-run / empty state experience
**Labels:** `frontend`, `ux`
- On first load with no spec: welcoming landing state
- Brief explanation of what the tool does
- Three input options clearly presented: upload, paste, URL
- Bundled example spec (Petstore or similar) with "Try with example" button
- Link to settings if no provider configured

#### Issue 6.2 — Error handling and edge cases
**Labels:** `hardening`
- Malformed spec: clear error message with line/location hint if available
- LLM API errors: surface provider error message, link to provider's status page
- Empty search results: helpful "no relevant endpoints found" state
- Large spec warning: if endpoint count > 300, warn that embedding may take a moment

#### Issue 6.3 — Keyboard navigation and accessibility
**Labels:** `a11y`
- Full keyboard navigation of sidebar and endpoint cards
- ARIA labels on all interactive elements
- Focus management when panels open/close
- Color contrast audit against WCAG AA

#### Issue 6.4 — README
**Labels:** `documentation`
- What it is and a screenshot/GIF
- Quick start: clone, `npm install`, `npm run dev`
- How to load a spec (file, paste, URL)
- How to configure a provider and API key
- Supported providers with links to get API keys
- Ollama setup instructions
- How to deploy your own instance
- Contributing guide link
- License

#### Issue 6.5 — Contributing guide
**Labels:** `documentation`
- How to add a new LLM provider adapter
- How to run tests
- PR conventions
- ADR process for architectural changes

#### Issue 6.6 — Example spec and demo deployment
**Labels:** `devops`
- Choose a rich public OpenAPI spec (Stripe, GitHub, or Petstore extended)
- Deploy a live demo to GitHub Pages
- Link prominently from README

---

### Milestone 7: Rails Engine (V2)
*Goal: The explorer can be mounted inside a Rails app as a gem.*

#### Issue 7.1 — Gem scaffold
**Labels:** `rails`, `v2`
- `bundle gem openapi_explorer`
- Set up as a Rails Engine
- `lib/openapi_explorer/engine.rb` with asset serving and route mounting

#### Issue 7.2 — Asset compilation and vendoring
**Labels:** `rails`, `v2`
- Add a `rake openapi_explorer:build` task that runs `npm run build` and copies `dist/` into `app/assets/`
- Or: vendor pre-built assets in the gem and publish to RubyGems without requiring Node in the host app
- Evaluate tradeoffs and decide approach

#### Issue 7.3 — Configuration interface
**Labels:** `rails`, `v2`
- `OpenApiExplorer.configure` block
- Options: `spec_path`, `llm_provider`, `api_key_source` (`:credentials` vs `:client_side`), `mount_path`
- Expose config to the Vue app via a `/api-docs/config.json` endpoint served by the engine

#### Issue 7.4 — Optional server-side LLM proxy
**Labels:** `rails`, `v2`
- When `api_key_source: :credentials`, the engine mounts a controller that proxies LLM embed and complete calls
- API key lives in `Rails.application.credentials`, never sent to the browser
- Vue app detects proxy mode from `config.json` and routes calls accordingly

#### Issue 7.5 — Auto-detect spec path
**Labels:** `rails`, `v2`
- Attempt to auto-detect spec from common locations: `public/api-docs/v1.yaml`, `swagger/v1/swagger.yaml`, `public/openapi.json`
- Fall back to requiring explicit `config.spec_path`
- Support passing a callable: `config.spec_path = -> { MyApp::ApiSpec.generate }`

#### Issue 7.6 — Gem release and documentation
**Labels:** `rails`, `v2`
- Publish to RubyGems
- Add Rails-specific README section
- Add example Rails app to `spec/dummy` or a separate example repo

---

## Open Questions (to revisit during development)

1. **OpenAPI 3.1 support** — 3.1 uses JSON Schema more strictly. Do we support it in V1 or defer?
2. **Component library final choice** — spike needed in Milestone 1 before committing
3. **Chunking granularity** — per-endpoint vs per-parameter. Revisit after first real embedding tests.
4. **Conversation memory limit** — how many turns before we truncate history to stay within context window?
5. **Spec size limits** — at what endpoint count do we warn users or paginate embedding?
6. **Rails Engine asset strategy** — pre-built vs. build-on-install (Issue 7.2)
