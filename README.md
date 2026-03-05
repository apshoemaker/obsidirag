# 🧠 Obsidirag

[LightRAG](https://github.com/HKUDS/LightRAG) knowledge graph indexing for Obsidian via **manual curation** — you choose which files and folders to index through right-click context menus and command palette actions. No chat UI — query your indexed vault via an external MCP server or the LightRAG API directly.

## ✨ What it does

- **🎯 You choose what to index** — right-click files or folders to add them to the knowledge graph
- **🔄 Tracks changes** — tracked files are automatically re-indexed on save (debounced)
- **📋 Optional new-file prompts** — get asked whether to index newly created files
- **🔍 MD5 change detection** — only actual content changes trigger re-indexing, reliable across sync services
- **🧹 Prune stale data** — clean up orphaned documents in LightRAG that aren't tracked locally
- **🖥️ Manages the server** — spawns and monitors a LightRAG process, or connects to an external one

## 📦 Installation

1. Build the plugin (see [Development](#-development)) or download a release
2. Copy `main.js`, `manifest.json`, and `styles.css` into your vault at `.obsidian/plugins/obsidirag/`
3. Enable "Obsidirag" in Obsidian's Community Plugins settings
4. Configure your LLM and embedding provider in the plugin settings

### Prerequisites

You need a working `lightrag-server` installation. Install it via pip:

```bash
pip install lightrag-hku[api]
```

Or point the plugin at any existing LightRAG server by disabling "Manage server process" and configuring the host/port.

For PDF/DOCX/PPTX/XLSX support, ensure the parsing libraries are installed:

```bash
pip install pypdf python-docx python-pptx openpyxl
```

For higher-quality document parsing (OCR, structured Markdown output), you can optionally install [Docling](https://github.com/DS4SD/docling) and pass `--docling` via the custom env vars or server command. This is not required — LightRAG falls back to the above libraries automatically.

## ⚙️ Configuration

Open **Settings > Obsidirag** in Obsidian. Settings are grouped into six sections.

### Server

| Setting | Default | Description |
|---------|---------|-------------|
| Manage server process | `true` | Spawn and manage the LightRAG process. Disable to connect to an external server. |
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
| File types | `all` | `all` (md, txt, pdf, docx, ...) or `markdown` only |
| Prompt on new file | `false` | Show a confirmation popup when a new file is created |
| Excluded folders | `.obsidian, .trash, .obsidirag` | Comma-separated folders to skip |
| Excluded files | `lightrag.log` | Comma-separated file names/paths to skip |
| Batch size | `10` | Text files per batch during bulk indexing |

### Advanced

| Setting | Default | Description |
|---------|---------|-------------|
| Chunk size | `1200` | Maximum chunk size for text splitting |
| Chunk overlap | `100` | Overlap between chunks |
| Max async | `4` | Concurrent LLM calls during LightRAG's entity extraction. Lower this (1-2) for local models like Ollama. |
| Custom env vars | | Additional `KEY=VALUE` lines passed as environment variables to the server process |

### Actions

- **▶️ Start** — Start the LightRAG server
- **⏹️ Stop** — Stop the LightRAG server
- **🔁 Restart** — Stop and restart the LightRAG server
- **🗑️ Clear tracking** — Remove tracking data without deleting documents from LightRAG

## 🔌 Supported providers

LLM and embedding bindings match what `lightrag-server` accepts:

**LLM:** `openai` · `ollama` · `lollms` · `openai-ollama` · `azure_openai` · `aws_bedrock` · `gemini`

**Embedding:** `openai` · `ollama` · `lollms` · `azure_openai` · `aws_bedrock` · `jina` · `gemini`

## 📄 Supported file types

**Text** (read as UTF-8, sent via `POST /documents/texts`):
`md`, `txt`, `csv`, `html`, `htm`, `xml`, `json`, `yaml`, `yml`, `log`, `ini`, `cfg`, `conf`, `tex`, `rtf`

**Binary** (uploaded via `POST /documents/upload`):
`pdf`, `docx`, `pptx`, `xlsx`, `epub`

PDF, DOCX, PPTX, and XLSX are parsed by LightRAG using `pypdf`, `python-docx`, `python-pptx`, and `openpyxl` respectively. Enable `--docling` for higher-quality parsing with OCR support.

Set "File types" to "Markdown only" in settings to restrict indexing to `.md` files.

## 🖱️ Right-click context menu

### On files

| Menu Item | Shows When | Action |
|-----------|-----------|--------|
| ➕ Add to Obsidirag index | File is eligible but not tracked | Index into LightRAG |
| 🔄 Re-index in Obsidirag | File is tracked | Re-read + re-upload |
| 🗑️ Remove from Obsidirag index | File is tracked | Delete from LightRAG + tracker |

### On folders

| Menu Item | Shows When | Action |
|-----------|-----------|--------|
| 📁 Add folder to Obsidirag index | Always (on folders) | Index all eligible untracked files recursively |
| 📁 Remove folder from Obsidirag index | Folder has tracked files | Remove all tracked files within |

## 🎮 Commands

Open the command palette (`Cmd/Ctrl+P`) and search for:

| Command | Description |
|---------|-------------|
| Index current file | Index the active editor file |
| Re-index all tracked files | Re-read and re-upload all currently tracked files |
| Show indexed files | Open a modal listing all tracked files with re-index/remove actions |
| Start LightRAG server | Start the server process |
| Stop LightRAG server | Stop the server process |
| Restart LightRAG server | Stop and restart the server |
| Prune unknown documents from LightRAG | Remove documents from LightRAG that aren't tracked locally |

## 📊 Status bar

The status bar indicator shows the current state:

| Color | Label | Meaning |
|-------|-------|---------|
| 🟢 Green | Ready | Server running, idle |
| 🟡 Yellow | Starting... | Server is starting up |
| 🔵 Blue | Indexing... | Files are being indexed |
| 🔴 Red | Error / Stopped | Server error or not running |

## 🔧 How indexing works

### Manual curation

Indexing is entirely manual — you decide what enters the knowledge graph:

1. **Right-click** a file or folder and choose "Add to Obsidirag index"
2. Use the **command palette** to index the current file
3. Use **"Show indexed files"** to see everything that's tracked, with options to re-index or remove

### Automatic re-indexing of tracked files

Once a file is tracked, edits are detected automatically. When you save a tracked file, it's re-indexed after a 5-second debounce. This only applies to files you've already chosen to index — new files are never indexed automatically (unless you enable "Prompt on new file").

### Change detection

The tracker stores an MD5 hash of each file's content (not mtime). This ensures reliable change detection even when files are synced via Dropbox, iCloud, Git, or other tools that may not preserve modification times.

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

### LightRAG data storage

LightRAG's workspace (graph database, caches, internal files) is stored in `.obsidirag/lightrag/` within the vault. This directory is excluded from indexing to prevent feedback loops.

### Server shutdown

When Obsidian quits, the plugin sends SIGTERM to the LightRAG process and waits up to 5 seconds for graceful shutdown. SIGKILL is never used — this protects LightRAG's data integrity.

## 🏗️ Architecture

```
src/
├── main.ts                  # Plugin entry point — commands, context menus, lifecycle
├── types.ts                 # Shared type definitions
├── constants.ts             # Defaults, file extensions, timing constants
├── settings.ts              # Native Obsidian PluginSettingTab (6 sections)
├── server/
│   ├── ServerManager.ts     # LightRAG process lifecycle (spawn, health, stop)
│   └── LightRAGClient.ts    # Typed HTTP client for LightRAG API
├── indexer/
│   ├── IndexTracker.ts      # Persistent hash-based tracking of indexed files
│   └── VaultIndexer.ts      # Manual indexing: indexFile, indexFiles, removeFile, removeFiles, reindexTracked
└── ui/
    ├── StatusBar.ts          # Colored dot + label status indicator
    └── IndexedFilesModal.ts  # Modal listing all tracked files with actions
```

Zero runtime dependencies beyond Obsidian's API and Node.js builtins (`child_process`, `crypto`, `os`).

## 🛠️ Development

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

## 📝 License

MIT
