# Obsidirag

Automatic [LightRAG](https://github.com/HKUDS/LightRAG) indexing for Obsidian. Keeps your vault continuously synced to a LightRAG knowledge graph — no manual ingestion, no chat UI. Query your indexed vault via an external MCP server or the LightRAG API directly.

## What it does

- **Starts a LightRAG server** automatically when Obsidian opens (or connects to an existing one)
- **Full-scans your vault** on first load, indexing all eligible files
- **Watches for changes** — new, modified, deleted, and renamed files are synced incrementally
- **Tracks what's indexed** via MD5 content hashes, so only actual changes trigger re-indexing
- **Handles deletions** — removed or renamed notes are cleaned up in LightRAG's graph
- **Right-click to exclude** — remove individual files from the index and exclude them from future scans

## Installation

1. Build the plugin (see [Development](#development)) or download a release
2. Copy `main.js`, `manifest.json`, and `styles.css` into your vault at `.obsidian/plugins/obsidirag/`
3. Enable "Obsidirag" in Obsidian's Community Plugins settings
4. Configure your LLM and embedding provider in the plugin settings

### Prerequisites

You need a working `lightrag-server` installation. Install it via pip:

```bash
pip install lightrag-hku[api]
```

Or point the plugin at any existing LightRAG server by disabling auto-start and configuring the host/port.

For PDF/DOCX/PPTX/XLSX support, ensure the parsing libraries are installed:

```bash
pip install pypdf python-docx python-pptx openpyxl
```

For higher-quality document parsing (OCR, structured Markdown output), you can optionally install [Docling](https://github.com/DS4SD/docling) and pass `--docling` via the custom env vars or server command. This is not required — LightRAG falls back to the above libraries automatically.

## Configuration

Open **Settings > Obsidirag** in Obsidian. Settings are grouped into six sections.

### Server

| Setting | Default | Description |
|---------|---------|-------------|
| Auto-start server | `true` | Spawn LightRAG on Obsidian launch. Disable to connect to an external server. |
| Server command | `lightrag-server` | Command/path to start the server (supports `~/` paths) |
| Host | `localhost` | Server hostname |
| Port | `9621` | Server port |
| Working directory | *(vault root)* | Directory for LightRAG process. Data is stored in `.obsidirag/lightrag/` within this directory. |

### LLM

| Setting | Default | Description |
|---------|---------|-------------|
| Binding | `openai` | LLM provider |
| Model | `gpt-4o-mini` | Model name |
| API key | | API key for the provider |
| Host | | Custom API host (for Ollama, LM Studio, etc.) |

### Embedding

| Setting | Default | Description |
|---------|---------|-------------|
| Binding | `openai` | Embedding provider |
| Model | `text-embedding-3-small` | Embedding model name |
| API key | *(uses LLM key)* | Separate API key, or leave empty to reuse the LLM key |
| Host | | Custom embedding API host |
| Dimensions | `1536` | Embedding vector dimensions |

### Indexing

| Setting | Default | Description |
|---------|---------|-------------|
| Enable automatic indexing | `true` | Toggle all automatic indexing |
| File types | `all` | `all` (md, txt, pdf, docx, ...) or `markdown` only |
| Excluded folders | `.obsidian, .trash, .obsidirag` | Comma-separated folders to skip |
| Excluded files | `lightrag.log` | Comma-separated file names/paths to skip |
| Debounce delay | `5000` ms | Wait time after last edit before indexing a modified file |
| Batch size | `10` | Text files per batch during full scan |

### Advanced

| Setting | Default | Description |
|---------|---------|-------------|
| Chunk size | `1200` | Maximum chunk size for text splitting |
| Chunk overlap | `100` | Overlap between chunks |
| Max async | `4` | Concurrent LLM calls during LightRAG's entity extraction. Lower this (1-2) for local models like Ollama. |
| Custom env vars | | Additional `KEY=VALUE` lines passed as environment variables to the server process |

### Actions

- **Restart** — Stop and restart the LightRAG server
- **Re-index** — Clear all tracking data and re-index the entire vault
- **Clear tracking** — Remove tracking data without re-indexing (next startup does a full scan)

## Supported providers

LLM and embedding bindings match what `lightrag-server` accepts:

**LLM:** `openai` &middot; `ollama` &middot; `lollms` &middot; `openai-ollama` &middot; `azure_openai` &middot; `aws_bedrock` &middot; `gemini`

**Embedding:** `openai` &middot; `ollama` &middot; `lollms` &middot; `azure_openai` &middot; `aws_bedrock` &middot; `jina` &middot; `gemini`

## Supported file types

**Text** (read as UTF-8, sent via `POST /documents/texts`):
`md`, `txt`, `csv`, `html`, `htm`, `xml`, `json`, `yaml`, `yml`, `log`, `ini`, `cfg`, `conf`, `tex`, `rtf`

**Binary** (uploaded via `POST /documents/upload`):
`pdf`, `docx`, `pptx`, `xlsx`, `epub`

PDF, DOCX, PPTX, and XLSX are parsed by LightRAG using `pypdf`, `python-docx`, `python-pptx`, and `openpyxl` respectively. Enable `--docling` for higher-quality parsing with OCR support.

Set "File types" to "Markdown only" in settings to restrict indexing to `.md` files.

## Commands

Open the command palette (`Cmd/Ctrl+P`) and search for:

| Command | Description |
|---------|-------------|
| Obsidirag: Re-index entire vault | Clears tracking data and does a full re-scan |
| Obsidirag: Restart LightRAG server | Stops and restarts the server process |
| Obsidirag: Pause automatic indexing | Temporarily stops all indexing |
| Obsidirag: Resume automatic indexing | Resumes indexing (catches up on changes) |
| Obsidirag: Prune unknown documents from LightRAG | Removes documents from LightRAG that aren't tracked by the plugin (e.g. stale test data) |

## File context menu

Right-click any indexed file in the vault to see **"Remove from Obsidirag index"**. This deletes the document from LightRAG and adds the file to the excluded files list so it won't be re-indexed.

## Status bar

The status bar indicator shows the current state:

- **Green** — Server running, ready
- **Yellow** — Server starting up
- **Blue (pulsing)** — Scanning vault or indexing files
- **Red** — Server stopped or error

Text labels: *Ready*, *Starting...*, *Scanning...*, *Indexing...*, *Paused*, *Error*, *Stopped*.

## How indexing works

### Startup

1. Plugin loads and connects to (or spawns) the LightRAG server
2. Loads the index tracker from `.obsidirag/index-tracker.json`
3. Performs a full vault scan:
   - Computes MD5 hash of each eligible file
   - Compares against stored hashes — only changed/new files are queued
   - Files in the tracker but missing from the vault are deleted from LightRAG
4. Sends queued files to LightRAG in batches. LightRAG handles deduplication and processing internally.

### Incremental updates

After the initial scan, vault events drive indexing:

- **File created** — Indexed immediately
- **File modified** — Debounced (default 5s after last edit), then hash-checked and re-indexed if changed
- **File deleted** — Removed from LightRAG using the stored document ID
- **File renamed** — Old entry deleted, new entry indexed

All vault event listeners are registered inside `workspace.onLayoutReady()` to avoid spurious create events during vault initialization.

### Change detection

The tracker stores an MD5 hash of each file's content (not just mtime). This ensures reliable change detection even when files are synced via Dropbox, iCloud, Git, or other tools that may not preserve modification times.

### LightRAG data storage

LightRAG's workspace (graph database, caches, internal files) is stored in `.obsidirag/lightrag/` within the vault. This directory is excluded from indexing to prevent feedback loops.

### Tracking data

Stored in `.obsidirag/index-tracker.json` at the vault root. Each entry records:

```json
{
  "path": "notes/example.md",
  "hash": "d41d8cd98f00b204e9800998ecf8427e",
  "mtime": 1700000000000,
  "indexedAt": 1700000000000,
  "docId": "lightrag-document-id"
}
```

Writes are atomic (write to temp file, then rename) to prevent corruption.

### Server shutdown

When Obsidian quits, the plugin sends SIGTERM to the LightRAG process, waits up to 5 seconds, then SIGKILL. A `process.on('exit')` handler ensures the child process is killed even if Obsidian exits abruptly.

## Architecture

```
src/
├── main.ts                # Plugin entry point — wires everything together
├── types.ts               # Shared type definitions
├── constants.ts           # Defaults, file extensions, timing constants
├── settings.ts            # Native Obsidian PluginSettingTab
├── server/
│   ├── ServerManager.ts   # LightRAG process lifecycle (spawn, health, kill)
│   └── LightRAGClient.ts  # Typed HTTP client for LightRAG API
├── indexer/
│   ├── IndexTracker.ts    # Persistent hash-based tracking of indexed files
│   ├── VaultIndexer.ts    # Full scan + incremental indexing orchestrator
│   └── EventHandler.ts    # Vault event watcher with per-file debouncing
└── ui/
    └── StatusBar.ts       # Server + indexing status indicator
```

Zero runtime dependencies beyond Obsidian's API and Node.js builtins (`child_process`, `crypto`, `os`).

## Development

```bash
# Install dependencies
npm install

# Development build (watch mode)
npm run dev

# Production build
npm run build

# Type check
npx tsc --noEmit
```

The build produces a single `main.js` file via esbuild.

## License

MIT
