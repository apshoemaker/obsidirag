export interface ObsidiragSettings {
	// Server
	manageServerProcess: boolean;
	serverCommand: string;
	serverHost: string;
	serverPort: number;
	serverWorkingDir: string;

	// LLM
	llmBinding: string;
	llmModel: string;
	llmApiKey: string;
	llmHost: string;

	// Embedding
	embeddingBinding: string;
	embeddingModel: string;
	embeddingApiKey: string;
	embeddingHost: string;
	embeddingDimensions: number;

	// Indexing
	indexFileTypes: "all" | "markdown";
	excludedFolders: string;
	excludedFiles: string;
	batchSize: number;
	promptOnNewFile: boolean;

	// Advanced
	chunkSize: number;
	chunkOverlap: number;
	maxAsync: number;
	customEnvVars: string;
}

export interface TrackedFile {
	path: string;
	hash: string;
	mtime: number;
	indexedAt: number;
	docId: string;
}

export interface IndexTrackerData {
	version: number;
	files: Record<string, TrackedFile>;
}

export type ServerStatus = "stopped" | "starting" | "running" | "error";
export type IndexingStatus = "idle" | "indexing";

export interface PipelineStatusResponse {
	status: string;
	remaining_jobs: number;
}

export interface InsertTextsResponse {
	status: string;
	document_count: number;
	document_ids?: string[];
}

export interface UploadResponse {
	status: string;
	document_count: number;
	document_ids?: string[];
}

export interface DeleteResponse {
	statuses: Record<string, string>;
}

export interface HealthResponse {
	status: string;
}
