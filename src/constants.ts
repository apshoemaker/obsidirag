import { ObsidiragSettings } from "./types";

export const DEFAULT_SETTINGS: ObsidiragSettings = {
	manageServerProcess: true,
	serverCommand: "lightrag-server",
	serverHost: "localhost",
	serverPort: 9621,
	serverWorkingDir: "",

	llmBinding: "openai",
	llmModel: "gpt-4o-mini",
	llmApiKey: "",
	llmHost: "",

	embeddingBinding: "openai",
	embeddingModel: "text-embedding-3-small",
	embeddingApiKey: "",
	embeddingHost: "",
	embeddingDimensions: 1536,

	indexFileTypes: "all",
	excludedFolders: ".obsidian, .trash, .obsidirag",
	excludedFiles: "lightrag.log",
	batchSize: 10,
	promptOnNewFile: false,

	chunkSize: 1200,
	chunkOverlap: 100,
	maxAsync: 4,
	customEnvVars: "",
};

export const TEXT_EXTENSIONS = new Set([
	"md", "txt", "csv", "html", "htm", "xml", "json", "yaml", "yml",
	"log", "ini", "cfg", "conf", "tex", "rtf",
]);

export const BINARY_EXTENSIONS = new Set([
	"pdf", "docx", "pptx", "xlsx", "epub",
]);

export const ALL_SUPPORTED_EXTENSIONS = new Set([
	...TEXT_EXTENSIONS,
	...BINARY_EXTENSIONS,
]);

export const LLM_BINDINGS = [
	"openai", "ollama", "lollms", "openai-ollama", "azure_openai",
	"aws_bedrock", "gemini",
];

export const EMBEDDING_BINDINGS = [
	"openai", "ollama", "lollms", "azure_openai",
	"aws_bedrock", "jina", "gemini",
];

export const HEALTH_CHECK_INTERVAL = 30_000;
export const HEALTH_CHECK_TIMEOUT = 5_000;
export const SERVER_STARTUP_TIMEOUT = 300_000;
export const SERVER_STARTUP_POLL_INTERVAL = 2_000;
export const GRACEFUL_SHUTDOWN_TIMEOUT = 5_000;
export const PIPELINE_POLL_INTERVAL = 2_000;
export const PIPELINE_POLL_TIMEOUT = 300_000;
export const MODIFY_DEBOUNCE_DELAY = 5_000;
export const TRACKER_DIR = ".obsidirag";
export const TRACKER_FILE = "index-tracker.json";
export const LIGHTRAG_WORKSPACE_DIR = ".obsidirag/lightrag";
