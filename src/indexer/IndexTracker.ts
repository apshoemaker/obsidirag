import { Vault } from "obsidian";
import { createHash } from "crypto";
import { IndexTrackerData, TrackedFile } from "../types";
import { TRACKER_DIR, TRACKER_FILE } from "../constants";

export class IndexTracker {
	private data: IndexTrackerData = { version: 1, files: {} };
	private vault: Vault;
	private dirty = false;

	constructor(vault: Vault) {
		this.vault = vault;
	}

	async load(): Promise<void> {
		const path = `${TRACKER_DIR}/${TRACKER_FILE}`;
		try {
			const adapter = this.vault.adapter;
			if (await adapter.exists(path)) {
				const raw = await adapter.read(path);
				this.data = JSON.parse(raw) as IndexTrackerData;
			}
		} catch (err) {
			console.error("Obsidirag: Failed to load index tracker", err);
			this.data = { version: 1, files: {} };
		}
	}

	async save(): Promise<void> {
		if (!this.dirty) return;

		const adapter = this.vault.adapter;
		const dir = TRACKER_DIR;
		const path = `${dir}/${TRACKER_FILE}`;
		const tempPath = `${dir}/${TRACKER_FILE}.tmp`;

		try {
			if (!(await adapter.exists(dir))) {
				await adapter.mkdir(dir);
			}

			const json = JSON.stringify(this.data, null, "\t");

			// Atomic write: write to temp file, then rename
			await adapter.write(tempPath, json);
			// Vault adapter doesn't have rename that overwrites, so remove then rename
			if (await adapter.exists(path)) {
				await adapter.remove(path);
			}
			await adapter.rename(tempPath, path);
			this.dirty = false;
		} catch (err) {
			console.error("Obsidirag: Failed to save index tracker", err);
			// Clean up temp file if it exists
			try {
				if (await adapter.exists(tempPath)) {
					await adapter.remove(tempPath);
				}
			} catch {
				// Ignore cleanup errors
			}
		}
	}

	getTracked(filePath: string): TrackedFile | undefined {
		return this.data.files[filePath];
	}

	getAllTracked(): Record<string, TrackedFile> {
		return { ...this.data.files };
	}

	mark(filePath: string, hash: string, mtime: number, docId: string): void {
		this.data.files[filePath] = {
			path: filePath,
			hash,
			mtime,
			indexedAt: Date.now(),
			docId,
		};
		this.dirty = true;
	}

	remove(filePath: string): TrackedFile | undefined {
		const tracked = this.data.files[filePath];
		if (tracked) {
			delete this.data.files[filePath];
			this.dirty = true;
		}
		return tracked;
	}

	clear(): void {
		this.data = { version: 1, files: {} };
		this.dirty = true;
	}

	hasChanged(filePath: string, hash: string): boolean {
		const tracked = this.data.files[filePath];
		if (!tracked) return true;
		return tracked.hash !== hash;
	}

	static computeHash(content: string | ArrayBuffer): string {
		const hash = createHash("md5");
		if (typeof content === "string") {
			hash.update(content);
		} else {
			hash.update(Buffer.from(content));
		}
		return hash.digest("hex");
	}
}
