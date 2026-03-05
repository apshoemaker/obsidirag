import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type ObsidiragPlugin from "./main";
import { ObsidiragSettings } from "./types";
import { DEFAULT_SETTINGS, LLM_BINDINGS, EMBEDDING_BINDINGS } from "./constants";

export class ObsidiragSettingTab extends PluginSettingTab {
	plugin: ObsidiragPlugin;

	constructor(app: App, plugin: ObsidiragPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		this.addServerSection(containerEl);
		this.addLLMSection(containerEl);
		this.addEmbeddingSection(containerEl);
		this.addIndexingSection(containerEl);
		this.addAdvancedSection(containerEl);
		this.addActionsSection(containerEl);
	}

	private addServerSection(containerEl: HTMLElement): void {
		containerEl.createEl("h2", { text: "Server" });

		new Setting(containerEl)
			.setName("Manage server process")
			.setDesc("Spawn and manage the LightRAG server process. Disable to connect to an externally running server.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.manageServerProcess)
					.onChange(async (value) => {
						this.plugin.settings.manageServerProcess = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Server command")
			.setDesc("Command to start the LightRAG server")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.serverCommand)
					.setValue(this.plugin.settings.serverCommand)
					.onChange(async (value) => {
						this.plugin.settings.serverCommand = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Host")
			.setDesc("Server host")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.serverHost)
					.setValue(this.plugin.settings.serverHost)
					.onChange(async (value) => {
						this.plugin.settings.serverHost = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Port")
			.setDesc("Server port")
			.addText((text) =>
				text
					.setPlaceholder(String(DEFAULT_SETTINGS.serverPort))
					.setValue(String(this.plugin.settings.serverPort))
					.onChange(async (value) => {
						const port = parseInt(value, 10);
						if (!isNaN(port) && port > 0 && port < 65536) {
							this.plugin.settings.serverPort = port;
							await this.plugin.saveSettings();
						}
					})
			);

		new Setting(containerEl)
			.setName("Working directory")
			.setDesc("Directory for LightRAG data. Leave empty to use vault root.")
			.addText((text) =>
				text
					.setPlaceholder("(vault root)")
					.setValue(this.plugin.settings.serverWorkingDir)
					.onChange(async (value) => {
						this.plugin.settings.serverWorkingDir = value;
						await this.plugin.saveSettings();
					})
			);
	}

	private addLLMSection(containerEl: HTMLElement): void {
		containerEl.createEl("h2", { text: "LLM" });

		new Setting(containerEl)
			.setName("Binding")
			.setDesc("LLM provider")
			.addDropdown((dropdown) => {
				for (const binding of LLM_BINDINGS) {
					dropdown.addOption(binding, binding);
				}
				dropdown
					.setValue(this.plugin.settings.llmBinding)
					.onChange(async (value) => {
						this.plugin.settings.llmBinding = value;
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName("Model")
			.setDesc("LLM model name")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.llmModel)
					.setValue(this.plugin.settings.llmModel)
					.onChange(async (value) => {
						this.plugin.settings.llmModel = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("API key")
			.setDesc("API key for the LLM provider")
			.addText((text) =>
				text
					.setPlaceholder("sk-...")
					.setValue(this.plugin.settings.llmApiKey)
					.onChange(async (value) => {
						this.plugin.settings.llmApiKey = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Host")
			.setDesc("Custom API host (for Ollama, LM Studio, etc.)")
			.addText((text) =>
				text
					.setPlaceholder("http://localhost:11434")
					.setValue(this.plugin.settings.llmHost)
					.onChange(async (value) => {
						this.plugin.settings.llmHost = value;
						await this.plugin.saveSettings();
					})
			);
	}

	private addEmbeddingSection(containerEl: HTMLElement): void {
		containerEl.createEl("h2", { text: "Embedding" });

		new Setting(containerEl)
			.setName("Binding")
			.setDesc("Embedding provider")
			.addDropdown((dropdown) => {
				for (const binding of EMBEDDING_BINDINGS) {
					dropdown.addOption(binding, binding);
				}
				dropdown
					.setValue(this.plugin.settings.embeddingBinding)
					.onChange(async (value) => {
						this.plugin.settings.embeddingBinding = value;
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName("Model")
			.setDesc("Embedding model name")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.embeddingModel)
					.setValue(this.plugin.settings.embeddingModel)
					.onChange(async (value) => {
						this.plugin.settings.embeddingModel = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("API key")
			.setDesc("API key for the embedding provider (leave empty to use LLM key)")
			.addText((text) =>
				text
					.setPlaceholder("(uses LLM API key)")
					.setValue(this.plugin.settings.embeddingApiKey)
					.onChange(async (value) => {
						this.plugin.settings.embeddingApiKey = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Host")
			.setDesc("Custom embedding API host")
			.addText((text) =>
				text
					.setPlaceholder("http://localhost:11434")
					.setValue(this.plugin.settings.embeddingHost)
					.onChange(async (value) => {
						this.plugin.settings.embeddingHost = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Dimensions")
			.setDesc("Embedding vector dimensions")
			.addText((text) =>
				text
					.setPlaceholder(String(DEFAULT_SETTINGS.embeddingDimensions))
					.setValue(String(this.plugin.settings.embeddingDimensions))
					.onChange(async (value) => {
						const dim = parseInt(value, 10);
						if (!isNaN(dim) && dim > 0) {
							this.plugin.settings.embeddingDimensions = dim;
							await this.plugin.saveSettings();
						}
					})
			);
	}

	private addIndexingSection(containerEl: HTMLElement): void {
		containerEl.createEl("h2", { text: "Indexing" });

		new Setting(containerEl)
			.setName("File types")
			.setDesc("Which file types to index")
			.addDropdown((dropdown) =>
				dropdown
					.addOption("all", "All supported (md, txt, pdf, docx, ...)")
					.addOption("markdown", "Markdown only (.md)")
					.setValue(this.plugin.settings.indexFileTypes)
					.onChange(async (value: "all" | "markdown") => {
						this.plugin.settings.indexFileTypes = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Prompt on new file")
			.setDesc("Show a popup asking to index when a new file is created")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.promptOnNewFile)
					.onChange(async (value) => {
						this.plugin.settings.promptOnNewFile = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Excluded folders")
			.setDesc("Comma-separated list of folders to exclude")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.excludedFolders)
					.setValue(this.plugin.settings.excludedFolders)
					.onChange(async (value) => {
						this.plugin.settings.excludedFolders = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Excluded files")
			.setDesc("Comma-separated list of file names to exclude")
			.addText((text) =>
				text
					.setPlaceholder("secret.md, draft.md")
					.setValue(this.plugin.settings.excludedFiles)
					.onChange(async (value) => {
						this.plugin.settings.excludedFiles = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Batch size")
			.setDesc("Number of text files to send per batch during bulk indexing")
			.addText((text) =>
				text
					.setPlaceholder(String(DEFAULT_SETTINGS.batchSize))
					.setValue(String(this.plugin.settings.batchSize))
					.onChange(async (value) => {
						const size = parseInt(value, 10);
						if (!isNaN(size) && size > 0) {
							this.plugin.settings.batchSize = size;
							await this.plugin.saveSettings();
						}
					})
			);
	}

	private addAdvancedSection(containerEl: HTMLElement): void {
		containerEl.createEl("h2", { text: "Advanced" });

		new Setting(containerEl)
			.setName("Chunk size")
			.setDesc("Maximum chunk size for text splitting")
			.addText((text) =>
				text
					.setPlaceholder(String(DEFAULT_SETTINGS.chunkSize))
					.setValue(String(this.plugin.settings.chunkSize))
					.onChange(async (value) => {
						const size = parseInt(value, 10);
						if (!isNaN(size) && size > 0) {
							this.plugin.settings.chunkSize = size;
							await this.plugin.saveSettings();
						}
					})
			);

		new Setting(containerEl)
			.setName("Chunk overlap")
			.setDesc("Overlap between chunks")
			.addText((text) =>
				text
					.setPlaceholder(String(DEFAULT_SETTINGS.chunkOverlap))
					.setValue(String(this.plugin.settings.chunkOverlap))
					.onChange(async (value) => {
						const overlap = parseInt(value, 10);
						if (!isNaN(overlap) && overlap >= 0) {
							this.plugin.settings.chunkOverlap = overlap;
							await this.plugin.saveSettings();
						}
					})
			);

		new Setting(containerEl)
			.setName("Max async operations")
			.setDesc("Maximum concurrent async operations for LightRAG")
			.addText((text) =>
				text
					.setPlaceholder(String(DEFAULT_SETTINGS.maxAsync))
					.setValue(String(this.plugin.settings.maxAsync))
					.onChange(async (value) => {
						const max = parseInt(value, 10);
						if (!isNaN(max) && max > 0) {
							this.plugin.settings.maxAsync = max;
							await this.plugin.saveSettings();
						}
					})
			);

		new Setting(containerEl)
			.setName("Custom environment variables")
			.setDesc("Additional env vars for the server (one per line, KEY=VALUE)")
			.addTextArea((text) =>
				text
					.setPlaceholder("SOME_VAR=value\nANOTHER=value")
					.setValue(this.plugin.settings.customEnvVars)
					.onChange(async (value) => {
						this.plugin.settings.customEnvVars = value;
						await this.plugin.saveSettings();
					})
			);
	}

	private addActionsSection(containerEl: HTMLElement): void {
		containerEl.createEl("h2", { text: "Actions" });

		new Setting(containerEl)
			.setName("Start server")
			.setDesc("Start the LightRAG server")
			.addButton((button) =>
				button.setButtonText("Start").onClick(async () => {
					new Notice("Obsidirag: Starting server...");
					await this.plugin.startServer();
				})
			);

		new Setting(containerEl)
			.setName("Stop server")
			.setDesc("Stop the LightRAG server")
			.addButton((button) =>
				button.setButtonText("Stop").onClick(async () => {
					await this.plugin.stopServer();
				})
			);

		new Setting(containerEl)
			.setName("Restart server")
			.setDesc("Stop and restart the LightRAG server")
			.addButton((button) =>
				button.setButtonText("Restart").onClick(async () => {
					new Notice("Obsidirag: Restarting server...");
					await this.plugin.restartServer();
				})
			);

		new Setting(containerEl)
			.setName("Clear tracking data")
			.setDesc("Remove all tracking data. Does not delete documents from LightRAG.")
			.addButton((button) =>
				button
					.setButtonText("Clear")
					.setWarning()
					.onClick(async () => {
						await this.plugin.clearTracking();
						new Notice("Obsidirag: Tracking data cleared");
					})
			);
	}
}
