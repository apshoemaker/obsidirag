import { Notice, TFile, Vault } from "obsidian";
import { ObsidiragSettings, IndexingStatus } from "../types";
import { IndexTracker } from "./IndexTracker";
import { LightRAGClient } from "../server/LightRAGClient";
import {
	BINARY_EXTENSIONS,
	ALL_SUPPORTED_EXTENSIONS,
	TRACKER_DIR,
} from "../constants";

export class VaultIndexer {
	private vault: Vault;
	private settings: ObsidiragSettings;
	private tracker: IndexTracker;
	private client: LightRAGClient;
	private onStatusChange: (status: IndexingStatus) => void;
	private _status: IndexingStatus = "idle";

	constructor(
		vault: Vault,
		settings: ObsidiragSettings,
		tracker: IndexTracker,
		client: LightRAGClient,
		onStatusChange: (status: IndexingStatus) => void
	) {
		this.vault = vault;
		this.settings = settings;
		this.tracker = tracker;
		this.client = client;
		this.onStatusChange = onStatusChange;
	}

	updateSettings(settings: ObsidiragSettings): void {
		this.settings = settings;
	}

	getStatus(): IndexingStatus {
		return this._status;
	}

	private setStatus(status: IndexingStatus): void {
		this._status = status;
		this.onStatusChange(status);
	}

	/** Index a single file into LightRAG. */
	async indexFile(file: TFile): Promise<void> {
		try {
			const content = await this.readFileContent(file);
			if (content === null) return;

			const hash = IndexTracker.computeHash(content);
			const ext = file.extension.toLowerCase();
			let docId: string;

			if (BINARY_EXTENSIONS.has(ext)) {
				const res = await this.client.uploadFile(
					file.name,
					content as ArrayBuffer
				);
				docId = res.document_ids?.[0] ?? `upload-${file.path}`;
			} else {
				const res = await this.client.insertTexts(
					[content as string],
					[file.name]
				);
				docId = res.document_ids?.[0] ?? `text-${file.path}`;
			}

			this.tracker.mark(file.path, hash, file.stat.mtime, docId);
			await this.tracker.save();
			console.log(`Obsidirag: Indexed ${file.path}`);
		} catch (err) {
			console.error(`Obsidirag: Failed to index ${file.path}`, err);
			throw err;
		}
	}

	/** Index multiple files in batches. */
	async indexFiles(files: TFile[]): Promise<{ indexed: number; failed: number }> {
		this.setStatus("indexing");
		let indexed = 0;
		let failed = 0;

		try {
			const textFiles: TFile[] = [];
			const binaryFiles: TFile[] = [];

			for (const file of files) {
				const ext = file.extension.toLowerCase();
				if (BINARY_EXTENSIONS.has(ext)) {
					binaryFiles.push(file);
				} else {
					textFiles.push(file);
				}
			}

			// Process text files in batches
			const totalBatches = Math.ceil(textFiles.length / this.settings.batchSize);
			for (let i = 0; i < textFiles.length; i += this.settings.batchSize) {
				const batchNum = Math.floor(i / this.settings.batchSize) + 1;
				const batch = textFiles.slice(i, i + this.settings.batchSize);
				const texts: string[] = [];
				const names: string[] = [];
				const hashes: string[] = [];

				for (const file of batch) {
					const content = await this.vault.read(file);
					texts.push(content);
					names.push(file.name);
					hashes.push(IndexTracker.computeHash(content));
				}

				try {
					const res = await this.client.insertTexts(texts, names);
					const docIds = res.document_ids ?? [];

					for (let j = 0; j < batch.length; j++) {
						const file = batch[j];
						const docId = docIds[j] ?? `text-${file.path}`;
						this.tracker.mark(file.path, hashes[j], file.stat.mtime, docId);
					}

					await this.tracker.save();
					indexed += batch.length;

					console.log(
						`Obsidirag: Batch ${batchNum}/${totalBatches} sent ` +
						`(${batch.length} text files)`
					);
				} catch (err) {
					console.error(`Obsidirag: Batch ${batchNum}/${totalBatches} failed`, err);
					failed += batch.length;
				}
			}

			// Process binary files one at a time
			for (const file of binaryFiles) {
				try {
					const data = await this.vault.readBinary(file);
					const hash = IndexTracker.computeHash(data);

					const res = await this.client.uploadFile(file.name, data);
					const docId = res.document_ids?.[0] ?? `upload-${file.path}`;
					this.tracker.mark(file.path, hash, file.stat.mtime, docId);
					await this.tracker.save();
					indexed++;
				} catch (err) {
					console.error(`Obsidirag: Failed to index binary ${file.path}`, err);
					failed++;
				}
			}
		} finally {
			this.setStatus("idle");
		}

		return { indexed, failed };
	}

	/** Remove a single file from LightRAG and tracker. */
	async removeFile(filePath: string): Promise<void> {
		const tracked = this.tracker.remove(filePath);
		if (!tracked) return;

		try {
			await this.client.deleteDocuments([tracked.docId]);
			await this.tracker.save();
			console.log(`Obsidirag: Removed ${filePath} from index`);
		} catch (err) {
			console.error(`Obsidirag: Failed to remove ${filePath} from LightRAG`, err);
			throw err;
		}
	}

	/** Remove multiple files from LightRAG and tracker. */
	async removeFiles(filePaths: string[]): Promise<{ removed: number; failed: number }> {
		let removed = 0;
		let failed = 0;

		for (const path of filePaths) {
			const tracked = this.tracker.remove(path);
			if (!tracked) continue;

			try {
				await this.client.deleteDocuments([tracked.docId]);
				removed++;
			} catch (err) {
				console.warn(`Obsidirag: Failed to remove ${path} from LightRAG`, err);
				failed++;
			}
		}
		await this.tracker.save();
		return { removed, failed };
	}

	/** Re-index all currently tracked files. */
	async reindexTracked(): Promise<void> {
		const tracked = this.tracker.getAllTracked();
		const paths = Object.keys(tracked);

		if (paths.length === 0) {
			new Notice("Obsidirag: No tracked files to re-index.");
			return;
		}

		const files: TFile[] = [];
		for (const path of paths) {
			const file = this.vault.getAbstractFileByPath(path);
			if (file instanceof TFile) {
				files.push(file);
			} else {
				// File no longer exists — remove stale tracker entry
				this.tracker.remove(path);
			}
		}

		if (files.length === 0) {
			await this.tracker.save();
			new Notice("Obsidirag: No tracked files found in vault.");
			return;
		}

		new Notice(`Obsidirag: Re-indexing ${files.length} tracked files...`);
		const { indexed, failed } = await this.indexFiles(files);
		new Notice(`Obsidirag: Re-indexed ${indexed} files.${failed > 0 ? ` ${failed} failed.` : ""}`);
	}

	isEligible(file: TFile): boolean {
		const ext = file.extension.toLowerCase();

		// Check extension
		if (this.settings.indexFileTypes === "markdown") {
			if (ext !== "md") return false;
		} else {
			if (!ALL_SUPPORTED_EXTENSIONS.has(ext)) return false;
		}

		// Check excluded folders
		const excludedFolders = this.settings.excludedFolders
			.split(",")
			.map((f) => f.trim())
			.filter((f) => f.length > 0);

		// Always exclude tracker directory
		if (file.path.startsWith(TRACKER_DIR + "/")) return false;

		for (const folder of excludedFolders) {
			if (file.path.startsWith(folder + "/") || file.path === folder) {
				return false;
			}
		}

		// Check excluded files
		const excludedFiles = this.settings.excludedFiles
			.split(",")
			.map((f) => f.trim())
			.filter((f) => f.length > 0);

		for (const pattern of excludedFiles) {
			if (file.path === pattern || file.name === pattern) {
				return false;
			}
		}

		return true;
	}

	private async readFileContent(file: TFile): Promise<string | ArrayBuffer | null> {
		try {
			const ext = file.extension.toLowerCase();
			if (BINARY_EXTENSIONS.has(ext)) {
				return await this.vault.readBinary(file);
			}
			return await this.vault.read(file);
		} catch (err) {
			console.warn(`Obsidirag: Failed to read ${file.path}`, err);
			return null;
		}
	}
}
