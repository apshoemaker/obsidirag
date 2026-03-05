import { Modal, App, Menu, Notice, Plugin, TFile, TFolder, TAbstractFile } from "obsidian";
import { ObsidiragSettings, ServerStatus, IndexingStatus } from "./types";
import { DEFAULT_SETTINGS, MODIFY_DEBOUNCE_DELAY } from "./constants";
import { ServerManager } from "./server/ServerManager";
import { LightRAGClient } from "./server/LightRAGClient";
import { IndexTracker } from "./indexer/IndexTracker";
import { VaultIndexer } from "./indexer/VaultIndexer";
import { StatusBar } from "./ui/StatusBar";
import { IndexedFilesModal } from "./ui/IndexedFilesModal";
import { ObsidiragSettingTab } from "./settings";

export default class ObsidiragPlugin extends Plugin {
	settings: ObsidiragSettings = DEFAULT_SETTINGS;

	private client!: LightRAGClient;
	private serverManager!: ServerManager;
	private tracker!: IndexTracker;
	private indexer!: VaultIndexer;
	private statusBar!: StatusBar;
	private modifyTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();

	async onload(): Promise<void> {
		await this.loadSettings();

		// Initialize components
		const vaultPath = this.getVaultBasePath();

		this.client = new LightRAGClient(
			this.settings.serverHost,
			this.settings.serverPort
		);

		this.statusBar = new StatusBar(this);

		this.serverManager = new ServerManager(
			this.settings,
			vaultPath,
			this.client,
			(status: ServerStatus) => this.statusBar.setServerStatus(status)
		);

		this.tracker = new IndexTracker(this.app.vault);

		this.indexer = new VaultIndexer(
			this.app.vault,
			this.settings,
			this.tracker,
			this.client,
			(status: IndexingStatus) => this.statusBar.setIndexingStatus(status)
		);

		// Register settings tab
		this.addSettingTab(new ObsidiragSettingTab(this.app, this));

		// Register commands
		this.addCommand({
			id: "index-current-file",
			name: "Index current file",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || !this.indexer.isEligible(file)) return false;
				if (this.serverManager.getStatus() !== "running") return false;
				if (!checking) this.indexCurrentFile(file);
				return true;
			},
		});

		this.addCommand({
			id: "reindex-tracked",
			name: "Re-index all tracked files",
			callback: () => this.reindexTracked(),
		});

		this.addCommand({
			id: "show-indexed-files",
			name: "Show indexed files",
			callback: () => {
				new IndexedFilesModal(this.app, this.indexer, this.tracker).open();
			},
		});

		this.addCommand({
			id: "start-server",
			name: "Start LightRAG server",
			callback: () => this.startServer(),
		});

		this.addCommand({
			id: "stop-server",
			name: "Stop LightRAG server",
			callback: () => this.stopServer(),
		});

		this.addCommand({
			id: "restart-server",
			name: "Restart LightRAG server",
			callback: () => this.restartServer(),
		});

		this.addCommand({
			id: "prune-unknown",
			name: "Prune unknown documents from LightRAG",
			callback: () => this.pruneUnknown(),
		});

		// File/folder context menu
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile) => {
				if (this.serverManager.getStatus() !== "running") return;

				if (file instanceof TFile) {
					this.addFileMenuItems(menu, file);
				} else if (file instanceof TFolder) {
					this.addFolderMenuItems(menu, file);
				}
			})
		);

		// Prompt to index newly created files
		this.registerEvent(
			this.app.vault.on("create", (file: TAbstractFile) => {
				if (!this.settings.promptOnNewFile) return;
				if (this.serverManager.getStatus() !== "running") return;
				if (!(file instanceof TFile)) return;
				if (!this.indexer.isEligible(file)) return;

				const modal = new ConfirmModal(
					this.app,
					`Add "${file.name}" to Obsidirag index?`,
					async (confirmed) => {
						if (!confirmed) return;
						try {
							await this.indexer.indexFile(file);
							new Notice(`Obsidirag: Indexed ${file.name}`);
						} catch {
							new Notice("Obsidirag: Failed to index. Check console.");
						}
					},
					"Index",
					false,
				);
				modal.open();
			})
		);

		// Re-index tracked files on modify (debounced)
		this.registerEvent(
			this.app.vault.on("modify", (file: TAbstractFile) => {
				if (this.serverManager.getStatus() !== "running") return;
				if (!(file instanceof TFile)) return;
				if (!this.tracker.getTracked(file.path)) return;

				// Clear existing timer for this file
				const existing = this.modifyTimers.get(file.path);
				if (existing) clearTimeout(existing);

				const timer = setTimeout(async () => {
					this.modifyTimers.delete(file.path);
					try {
						await this.indexer.indexFile(file);
						console.log(`Obsidirag: Re-indexed ${file.path} on save`);
					} catch (err) {
						console.error(`Obsidirag: Failed to re-index ${file.path} on save`, err);
					}
				}, MODIFY_DEBOUNCE_DELAY);

				this.modifyTimers.set(file.path, timer);
			})
		);

		// Load tracker on layout ready
		this.app.workspace.onLayoutReady(async () => {
			await this.tracker.load();
		});

		console.log("Obsidirag plugin loaded");
	}

	async onunload(): Promise<void> {
		for (const timer of this.modifyTimers.values()) {
			clearTimeout(timer);
		}
		this.modifyTimers.clear();
		await this.serverManager.stop();
		console.log("Obsidirag plugin unloaded");
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);

		// Propagate settings changes to components
		const vaultPath = this.getVaultBasePath();
		this.client.updateBaseUrl(this.settings.serverHost, this.settings.serverPort);
		this.serverManager.updateSettings(this.settings, vaultPath);
		this.indexer.updateSettings(this.settings);
	}

	async startServer(): Promise<void> {
		const started = await this.serverManager.start();
		if (started) {
			new Notice("Obsidirag: Server started");
		} else {
			new Notice("Obsidirag: Server failed to start");
		}
	}

	async stopServer(): Promise<void> {
		await this.serverManager.stop();
		new Notice("Obsidirag: Server stopped");
	}

	async restartServer(): Promise<void> {
		const started = await this.serverManager.restart();
		if (started) {
			new Notice("Obsidirag: Server restarted");
		} else {
			new Notice("Obsidirag: Server failed to start");
		}
	}

	async clearTracking(): Promise<void> {
		this.tracker.clear();
		await this.tracker.save();
	}

	private addFileMenuItems(menu: Menu, file: TFile): void {
		const tracked = this.tracker.getTracked(file.path);

		if (tracked) {
			// File is indexed — offer re-index and remove
			menu.addItem((item) => {
				item.setTitle("Re-index in Obsidirag")
					.setIcon("refresh-cw")
					.onClick(async () => {
						try {
							await this.indexer.indexFile(file);
							new Notice(`Obsidirag: Re-indexed ${file.name}`);
						} catch {
							new Notice("Obsidirag: Failed to re-index. Check console.");
						}
					});
			});

			menu.addItem((item) => {
				item.setTitle("Remove from Obsidirag index")
					.setIcon("trash")
					.onClick(async () => {
						try {
							await this.indexer.removeFile(file.path);
							new Notice(`Obsidirag: Removed ${file.name} from index`);
						} catch {
							new Notice("Obsidirag: Failed to remove from index. Check console.");
						}
					});
			});
		} else if (this.indexer.isEligible(file)) {
			// File is eligible but not indexed — offer add
			menu.addItem((item) => {
				item.setTitle("Add to Obsidirag index")
					.setIcon("plus")
					.onClick(async () => {
						try {
							await this.indexer.indexFile(file);
							new Notice(`Obsidirag: Indexed ${file.name}`);
						} catch {
							new Notice("Obsidirag: Failed to index. Check console.");
						}
					});
			});
		}
	}

	private addFolderMenuItems(menu: Menu, folder: TFolder): void {
		menu.addItem((item) => {
			item.setTitle("Add folder to Obsidirag index")
				.setIcon("folder-plus")
				.onClick(async () => {
					const files = this.getEligibleUntrackedFiles(folder);
					if (files.length === 0) {
						new Notice("Obsidirag: No eligible untracked files in this folder.");
						return;
					}
					new Notice(`Obsidirag: Indexing ${files.length} files from ${folder.name}...`);
					const { indexed, failed } = await this.indexer.indexFiles(files);
					new Notice(
						`Obsidirag: Indexed ${indexed} files from ${folder.name}.` +
						(failed > 0 ? ` ${failed} failed.` : "")
					);
				});
		});

		// Only show remove if there are tracked files in this folder
		const trackedInFolder = this.getTrackedFilesInFolder(folder);
		if (trackedInFolder.length > 0) {
			menu.addItem((item) => {
				item.setTitle("Remove folder from Obsidirag index")
					.setIcon("folder-minus")
					.onClick(async () => {
						new Notice(`Obsidirag: Removing ${trackedInFolder.length} files from ${folder.name}...`);
						const { removed, failed } = await this.indexer.removeFiles(trackedInFolder);
						new Notice(
							`Obsidirag: Removed ${removed} files from ${folder.name}.` +
							(failed > 0 ? ` ${failed} failed.` : "")
						);
					});
			});
		}
	}

	private getEligibleUntrackedFiles(folder: TFolder): TFile[] {
		const files: TFile[] = [];
		for (const child of folder.children) {
			if (child instanceof TFile) {
				if (this.indexer.isEligible(child) && !this.tracker.getTracked(child.path)) {
					files.push(child);
				}
			} else if (child instanceof TFolder) {
				files.push(...this.getEligibleUntrackedFiles(child));
			}
		}
		return files;
	}

	private getTrackedFilesInFolder(folder: TFolder): string[] {
		const paths: string[] = [];
		for (const child of folder.children) {
			if (child instanceof TFile) {
				if (this.tracker.getTracked(child.path)) {
					paths.push(child.path);
				}
			} else if (child instanceof TFolder) {
				paths.push(...this.getTrackedFilesInFolder(child));
			}
		}
		return paths;
	}

	private async indexCurrentFile(file: TFile): Promise<void> {
		if (this.serverManager.getStatus() !== "running") {
			new Notice("Obsidirag: Server not running.");
			return;
		}
		try {
			await this.indexer.indexFile(file);
			new Notice(`Obsidirag: Indexed ${file.name}`);
		} catch {
			new Notice("Obsidirag: Failed to index. Check console.");
		}
	}

	private async reindexTracked(): Promise<void> {
		if (this.serverManager.getStatus() !== "running") {
			new Notice("Obsidirag: Server not running. Start server first.");
			return;
		}
		await this.indexer.reindexTracked();
	}

	async pruneUnknown(): Promise<void> {
		if (this.serverManager.getStatus() !== "running") {
			new Notice("Obsidirag: Server not running.");
			return;
		}

		try {
			new Notice("Obsidirag: Fetching document list from LightRAG...");
			const remoteIds = await this.client.listDocumentIds();
			const tracked = this.tracker.getAllTracked();

			// Collect all doc IDs our tracker knows about
			const knownIds = new Set<string>();
			for (const entry of Object.values(tracked)) {
				knownIds.add(entry.docId);
			}

			const trackedCount = knownIds.size;
			const unknownIds = remoteIds.filter((id) => !knownIds.has(id));

			if (unknownIds.length === 0) {
				new Notice("Obsidirag: No unknown documents found.");
				return;
			}

			// Safety check: refuse if tracker is empty
			if (trackedCount === 0) {
				new Notice(
					"Obsidirag: Tracker is empty — would delete everything. " +
					"Index some files first so the tracker knows which documents are yours."
				);
				return;
			}

			// Safety check: warn if deleting most documents
			if (unknownIds.length > remoteIds.length * 0.5) {
				const confirmed = await new Promise<boolean>((resolve) => {
					const modal = new ConfirmModal(
						this.app,
						`Prune will delete ${unknownIds.length} of ${remoteIds.length} documents ` +
						`(tracker knows ${trackedCount}). Continue?`,
						resolve
					);
					modal.open();
				});
				if (!confirmed) {
					new Notice("Obsidirag: Prune cancelled.");
					return;
				}
			}

			new Notice(`Obsidirag: Removing ${unknownIds.length} unknown documents...`);
			await this.client.deleteDocuments(unknownIds);
			new Notice(`Obsidirag: Pruned ${unknownIds.length} unknown documents.`);
		} catch (err) {
			console.error("Obsidirag: Prune failed", err);
			new Notice("Obsidirag: Prune failed. Check console for details.");
		}
	}

	private getVaultBasePath(): string {
		const adapter = this.app.vault.adapter;
		if ("getBasePath" in adapter && typeof adapter.getBasePath === "function") {
			return adapter.getBasePath() as string;
		}
		return "";
	}
}

class ConfirmModal extends Modal {
	private message: string;
	private resolve: (value: boolean) => void;
	private confirmLabel: string;
	private warning: boolean;

	constructor(
		app: App,
		message: string,
		resolve: (value: boolean) => void,
		confirmLabel = "Delete",
		warning = true,
	) {
		super(app);
		this.message = message;
		this.resolve = resolve;
		this.confirmLabel = confirmLabel;
		this.warning = warning;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.createEl("p", { text: this.message });

		const buttonContainer = contentEl.createDiv({ cls: "modal-button-container" });

		buttonContainer
			.createEl("button", { text: "Cancel" })
			.addEventListener("click", () => {
				this.resolve(false);
				this.close();
			});

		const confirmBtn = buttonContainer.createEl("button", {
			text: this.confirmLabel,
			cls: this.warning ? "mod-warning" : "mod-cta",
		});
		confirmBtn.addEventListener("click", () => {
			this.resolve(true);
			this.close();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
