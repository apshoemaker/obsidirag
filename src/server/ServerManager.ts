import { ChildProcess, spawn } from "child_process";
import { join } from "path";
import { homedir } from "os";
import { Notice } from "obsidian";
import { ObsidiragSettings, ServerStatus } from "../types";
import { LightRAGClient } from "./LightRAGClient";
import {
	HEALTH_CHECK_INTERVAL,
	SERVER_STARTUP_POLL_INTERVAL,
	SERVER_STARTUP_TIMEOUT,
	GRACEFUL_SHUTDOWN_TIMEOUT,
	LIGHTRAG_WORKSPACE_DIR,
} from "../constants";

export class ServerManager {
	private process: ChildProcess | null = null;
	private healthInterval: ReturnType<typeof setInterval> | null = null;
	private status: ServerStatus = "stopped";
	private onStatusChange: (status: ServerStatus) => void;
	private client: LightRAGClient;
	private settings: ObsidiragSettings;
	private workingDir: string;
	private exitHandler: (() => void) | null = null;

	constructor(
		settings: ObsidiragSettings,
		vaultPath: string,
		client: LightRAGClient,
		onStatusChange: (status: ServerStatus) => void
	) {
		this.settings = settings;
		this.workingDir = settings.serverWorkingDir || vaultPath;
		this.client = client;
		this.onStatusChange = onStatusChange;
	}

	updateSettings(settings: ObsidiragSettings, vaultPath: string): void {
		this.settings = settings;
		this.workingDir = settings.serverWorkingDir || vaultPath;
	}

	getStatus(): ServerStatus {
		return this.status;
	}

	private setStatus(status: ServerStatus): void {
		this.status = status;
		this.onStatusChange(status);
	}

	async start(): Promise<boolean> {
		if (this.status === "running") return true;

		if (!this.settings.manageServerProcess) {
			// External mode — just check if server is already running
			const healthy = await this.client.health();
			this.setStatus(healthy ? "running" : "stopped");
			if (healthy) this.startHealthPolling();
			return healthy;
		}

		this.setStatus("starting");

		try {
			// Wait for any lingering server from a previous session to die
			// before spawning a new one (prevents workspace conflicts)
			if (await this.client.health()) {
				console.log("Obsidirag: Existing server detected on port, waiting for it to stop...");
				const waitStart = Date.now();
				while (Date.now() - waitStart < GRACEFUL_SHUTDOWN_TIMEOUT) {
					await sleep(1_000);
					if (!(await this.client.health())) break;
				}
				if (await this.client.health()) {
					console.log("Obsidirag: Existing server still running, connecting to it instead");
					this.setStatus("running");
					this.startHealthPolling();
					return true;
				}
			}

			const command = expandTilde(this.settings.serverCommand);
			const args = this.buildCliArgs();
			const env = this.buildEnv();

			this.process = spawn(command, args, {
				cwd: this.workingDir,
				env,
				stdio: ["ignore", "pipe", "pipe"],
				detached: false,
			});

			this.process.stdout?.on("data", (data: Buffer) => {
				console.log(`Obsidirag server: ${data.toString().trim()}`);
			});

			this.process.stderr?.on("data", (data: Buffer) => {
				// Python logging goes to stderr by default; not necessarily errors
				console.log(`Obsidirag server: ${data.toString().trim()}`);
			});

			this.process.on("exit", (code) => {
				console.log(`Obsidirag server exited with code ${code}`);
				this.process = null;
				if (this.status !== "stopped") {
					this.setStatus("error");
				}
			});

			this.process.on("error", (err) => {
				console.error(`Obsidirag server error: ${err.message}`);
				this.process = null;
				this.setStatus("error");
				new Notice("Obsidirag: Server failed to start. Check console for details.");
			});

			// Safety net: terminate the child if Obsidian's process exits
			// before onunload can run our async stop()
			this.exitHandler = () => {
				try { this.process?.kill("SIGTERM"); } catch { /* */ }
			};
			process.on("exit", this.exitHandler);

			const started = await this.waitForStartup();
			if (started) {
				this.setStatus("running");
				this.startHealthPolling();
				new Notice("Obsidirag: Server is running");
				return true;
			} else {
				this.setStatus("error");
				new Notice("Obsidirag: Server failed to start. Check console for details.");
				return false;
			}
		} catch (err) {
			console.error("Obsidirag: Failed to start server", err);
			this.setStatus("error");
			new Notice("Obsidirag: Server failed to start. Check console for details.");
			return false;
		}
	}

	async stop(): Promise<void> {
		this.stopHealthPolling();

		if (this.exitHandler) {
			process.removeListener("exit", this.exitHandler);
			this.exitHandler = null;
		}

		if (!this.process) {
			this.setStatus("stopped");
			return;
		}

		this.setStatus("stopped");
		const proc = this.process;
		this.process = null;

		// SIGTERM only — no SIGKILL. Let LightRAG flush data to disk gracefully.
		// SIGKILL can corrupt the workspace database and cause empty indexes.
		try { proc.kill("SIGTERM"); } catch { /* already dead */ }

		await new Promise<void>((resolve) => {
			const timeout = setTimeout(() => {
				console.warn("Obsidirag: Server did not exit within timeout, but not sending SIGKILL to protect data");
				resolve();
			}, GRACEFUL_SHUTDOWN_TIMEOUT);
			proc.on("exit", () => {
				clearTimeout(timeout);
				resolve();
			});
		});
	}

	async restart(): Promise<boolean> {
		await this.stop();
		return this.start();
	}

	private async waitForStartup(): Promise<boolean> {
		const start = Date.now();
		while (Date.now() - start < SERVER_STARTUP_TIMEOUT) {
			if (!this.process) return false;
			const healthy = await this.client.health();
			if (healthy) return true;
			await sleep(SERVER_STARTUP_POLL_INTERVAL);
		}
		return false;
	}

	private startHealthPolling(): void {
		this.stopHealthPolling();
		this.healthInterval = setInterval(async () => {
			const healthy = await this.client.health();
			if (!healthy && this.status === "running") {
				this.setStatus("error");
			} else if (healthy && this.status === "error") {
				this.setStatus("running");
			}
		}, HEALTH_CHECK_INTERVAL);
	}

	private stopHealthPolling(): void {
		if (this.healthInterval) {
			clearInterval(this.healthInterval);
			this.healthInterval = null;
		}
	}

	private buildCliArgs(): string[] {
		const s = this.settings;
		const args: string[] = [
			"--host", s.serverHost,
			"--port", String(s.serverPort),
			"--llm-binding", s.llmBinding,
			"--embedding-binding", s.embeddingBinding,
			"--max-async", String(s.maxAsync),
			"--log-level", "WARNING",
		];

		if (this.workingDir) {
			args.push("--working-dir", this.workingDir);
			// Put LightRAG's data inside .obsidirag/ so its internal files
			// (kv_store_*.json, vdb_*.json, etc.) don't trigger re-indexing
			args.push("--workspace", join(this.workingDir, LIGHTRAG_WORKSPACE_DIR));
		}

		return args;
	}

	private buildEnv(): Record<string, string> {
		const s = this.settings;
		const env: Record<string, string> = { ...process.env as Record<string, string> };

		// Suppress noisy Python warnings from LightRAG dependencies
		env["PYTHONWARNINGS"] = "ignore::DeprecationWarning,ignore::UserWarning";

		const set = (key: string, value: string | number) => {
			if (value !== "" && value !== undefined) {
				env[key] = String(value);
			}
		};

		// LLM settings
		set("LLM_MODEL", s.llmModel);
		if (s.llmApiKey) set("LLM_BINDING_API_KEY", s.llmApiKey);
		if (s.llmHost) set("LLM_BINDING_HOST", s.llmHost);

		// Embedding settings
		set("EMBEDDING_MODEL", s.embeddingModel);
		if (s.embeddingApiKey) set("EMBEDDING_BINDING_API_KEY", s.embeddingApiKey);
		if (s.embeddingHost) set("EMBEDDING_BINDING_HOST", s.embeddingHost);
		set("EMBEDDING_DIM", s.embeddingDimensions);

		// Chunking
		set("CHUNK_SIZE", s.chunkSize);
		set("CHUNK_OVERLAP_SIZE", s.chunkOverlap);

		// Custom env vars
		if (s.customEnvVars.trim()) {
			for (const line of s.customEnvVars.split("\n")) {
				const trimmed = line.trim();
				if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
					const eqIdx = trimmed.indexOf("=");
					const key = trimmed.slice(0, eqIdx).trim();
					const value = trimmed.slice(eqIdx + 1).trim();
					if (key) env[key] = value;
				}
			}
		}

		return env;
	}
}

function expandTilde(filepath: string): string {
	if (filepath.startsWith("~/")) {
		return homedir() + filepath.slice(1);
	}
	return filepath;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
