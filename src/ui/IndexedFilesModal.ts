import { App, Modal, Notice, TFile } from "obsidian";
import { TrackedFile } from "../types";
import { VaultIndexer } from "../indexer/VaultIndexer";
import { IndexTracker } from "../indexer/IndexTracker";

export class IndexedFilesModal extends Modal {
	private indexer: VaultIndexer;
	private tracker: IndexTracker;

	constructor(app: App, indexer: VaultIndexer, tracker: IndexTracker) {
		super(app);
		this.indexer = indexer;
		this.tracker = tracker;
	}

	onOpen(): void {
		this.renderList();
	}

	onClose(): void {
		this.contentEl.empty();
	}

	private renderList(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl("h2", { text: "Indexed Files" });

		const tracked = this.tracker.getAllTracked();
		const entries = Object.values(tracked).sort((a, b) =>
			a.path.localeCompare(b.path)
		);

		if (entries.length === 0) {
			contentEl.createEl("p", {
				text: "No files are currently indexed. Right-click a file or folder to add it.",
				cls: "obsidirag-modal-empty",
			});
			return;
		}

		contentEl.createEl("p", {
			text: `${entries.length} file${entries.length === 1 ? "" : "s"} indexed`,
			cls: "obsidirag-modal-count",
		});

		const listEl = contentEl.createEl("div", { cls: "obsidirag-file-list" });

		for (const entry of entries) {
			this.renderEntry(listEl, entry);
		}
	}

	private renderEntry(container: HTMLElement, entry: TrackedFile): void {
		const row = container.createEl("div", { cls: "obsidirag-file-row" });

		const info = row.createEl("div", { cls: "obsidirag-file-info" });
		info.createEl("span", { text: entry.path, cls: "obsidirag-file-path" });
		const date = new Date(entry.indexedAt);
		info.createEl("span", {
			text: `Indexed ${date.toLocaleDateString()} ${date.toLocaleTimeString()}`,
			cls: "obsidirag-file-date",
		});

		const actions = row.createEl("div", { cls: "obsidirag-file-actions" });

		const reindexBtn = actions.createEl("button", { text: "Re-index" });
		reindexBtn.addEventListener("click", async () => {
			const file = this.app.vault.getAbstractFileByPath(entry.path);
			if (!(file instanceof TFile)) {
				new Notice(`Obsidirag: File not found in vault: ${entry.path}`);
				return;
			}
			try {
				reindexBtn.disabled = true;
				reindexBtn.setText("...");
				await this.indexer.indexFile(file);
				new Notice(`Obsidirag: Re-indexed ${file.name}`);
				this.renderList();
			} catch {
				new Notice(`Obsidirag: Failed to re-index ${file.name}`);
			}
		});

		const removeBtn = actions.createEl("button", {
			text: "Remove",
			cls: "mod-warning",
		});
		removeBtn.addEventListener("click", async () => {
			try {
				removeBtn.disabled = true;
				removeBtn.setText("...");
				await this.indexer.removeFile(entry.path);
				new Notice(`Obsidirag: Removed ${entry.path}`);
				this.renderList();
			} catch {
				new Notice(`Obsidirag: Failed to remove ${entry.path}`);
			}
		});
	}
}
