# Obsidirag

Obsidian plugin that indexes vault notes into a [LightRAG](https://github.com/HKUDS/LightRAG) knowledge graph server via **manual curation** — you choose which files and folders to index through right-click context menus and command palette actions. No chat UI — querying happens via an external MCP server or direct LightRAG API calls.

## Architecture

```
src/
├── main.ts                  # Plugin entry point, command registration, context menus, lifecycle
├── types.ts                 # All interfaces: ObsidiragSettings, TrackedFile, API responses, status unions
├── constants.ts             # DEFAULT_SETTINGS, file extensions, LLM/embedding bindings, timing constants
├── settings.ts              # Native Obsidian PluginSettingTab (6 sections)
├── server/
│   ├── ServerManager.ts     # Spawns/monitors/stops LightRAG process, health polling
│   └── LightRAGClient.ts    # HTTP client wrapping LightRAG REST API (insertTexts, uploadFile, delete, etc.)
├── indexer/
│   ├── IndexTracker.ts      # Hash-based file tracking, persists to .obsidirag/index-tracker.json
│   └── VaultIndexer.ts      # Manual indexing: indexFile, indexFiles, removeFile, removeFiles, reindexTracked
└── ui/
    ├── StatusBar.ts         # Colored dot + label status indicator
    └── IndexedFilesModal.ts # Modal listing all tracked files with re-index/remove actions
```

## Build & Dev

```bash
npm run dev          # esbuild watch mode (inline sourcemaps)
npm run build        # Production build → main.js (tree-shaken, no sourcemaps)
npx tsc --noEmit     # Type check only
```

- **Entry**: `src/main.ts` → **Output**: `main.js` (CommonJS, ES2020)
- **Zero runtime deps** beyond Obsidian API + Node builtins
- **Install**: copy `main.js`, `manifest.json`, `styles.css` to `.obsidian/plugins/obsidirag/`

## Versioning

Bump the patch version in **both** `package.json` and `manifest.json` on every code change (keep them in sync). Use semver: patch for fixes/tweaks, minor for new features, major for breaking changes.

## Data Flow

### Startup
1. `onload()` → load settings → create all components (no EventHandler)
2. `workspace.onLayoutReady()` → load tracker
3. Server started manually via command or settings button

### Manual Indexing (via context menu or commands)
- **Add file**: right-click → "Add to Obsidirag index" → `indexer.indexFile(file)`
- **Add folder**: right-click → "Add folder to Obsidirag index" → `indexer.indexFiles(eligibleFiles)`
- **Re-index file**: right-click → "Re-index in Obsidirag" → re-reads content, re-uploads to LightRAG
- **Remove file**: right-click → "Remove from Obsidirag index" → deletes from LightRAG + tracker
- **Remove folder**: right-click → "Remove folder from Obsidirag index" → removes all tracked files within

### Shutdown
- `onunload()` → SIGTERM server (never SIGKILL)

## Key Design Decisions

- **Manual curation** — no automatic indexing; the user decides what enters the knowledge graph
- **MD5 hash** (not mtime) for change detection — reliable across sync services (iCloud, Dropbox, Git)
- **Atomic tracker writes** — write to `.tmp`, remove old, rename — prevents corruption on crash
- **SIGTERM only** for server shutdown — preserves LightRAG data integrity (5s graceful timeout)
- **Text vs binary separation** — text files batched via `/documents/texts`, binary via `/documents/upload`

## File Types

- **Text**: md, txt, csv, html, htm, xml, json, yaml, yml, log, ini, cfg, conf, tex, rtf
- **Binary**: pdf, docx, pptx, xlsx, epub
- Configurable: index all supported types or markdown only

## Right-Click Context Menu

### On Files
| Menu Item | Shows When | Action |
|-----------|-----------|--------|
| Add to Obsidirag index | File is eligible but not tracked | Index into LightRAG |
| Re-index in Obsidirag | File is tracked | Re-read + re-upload |
| Remove from Obsidirag index | File is tracked | Delete from LightRAG + tracker |

### On Folders
| Menu Item | Shows When | Action |
|-----------|-----------|--------|
| Add folder to Obsidirag index | Always (on folders) | Index all eligible untracked files recursively |
| Remove folder from Obsidirag index | Folder has tracked files | Remove all tracked files within |

## Plugin Commands

| Command | Description |
|---------|-------------|
| `index-current-file` | Index the active editor file |
| `reindex-tracked` | Re-index all currently tracked files |
| `show-indexed-files` | Open modal listing all tracked files with actions |
| `start-server` | Start the LightRAG server |
| `stop-server` | Stop the LightRAG server |
| `restart-server` | Stop and restart the LightRAG server |
| `prune-unknown` | Remove LightRAG docs not tracked locally |

## Important Paths

| Path | Purpose |
|------|---------|
| `.obsidirag/index-tracker.json` | Persistent file tracking (hashes, docIds) |
| `.obsidirag/lightrag/` | LightRAG workspace data (excluded from indexing) |

## Settings (ObsidiragSettings)

Six sections in the settings tab:
- **Server**: manageServerProcess, serverCommand, host, port, workingDir
- **LLM**: binding (openai/ollama/etc.), model, apiKey, host
- **Embedding**: binding, model, apiKey, host, dimensions
- **Indexing**: fileTypes, promptOnNewFile, excludedFolders, excludedFiles, batchSize
- **Advanced**: chunkSize, chunkOverlap, maxAsync, customEnvVars
- **Actions**: start/stop/restart server, clear tracking

## Timing Constants

| Constant | Value |
|----------|-------|
| Health check interval | 30s |
| Health check timeout | 5s |
| Server startup timeout | 5 min |
| Server startup poll | 2s |
| Graceful shutdown timeout | 5s |
| Pipeline poll interval | 2s |
| Pipeline poll timeout | 5 min |
| Modify debounce delay | 5s |

## TypeScript Gotcha

When a class field is set within a method, TS narrows it and won't let you compare against other union members later. Use `this.getStatus()` (method call) instead of `this._status` (field access) to defeat narrowing in `finally` blocks.
