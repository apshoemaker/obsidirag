import { requestUrl } from "obsidian";
import {
	HealthResponse,
	InsertTextsResponse,
	UploadResponse,
	DeleteResponse,
	PipelineStatusResponse,
} from "../types";
import { HEALTH_CHECK_TIMEOUT, PIPELINE_POLL_INTERVAL, PIPELINE_POLL_TIMEOUT } from "../constants";

export class LightRAGClient {
	private baseUrl: string;

	constructor(host: string, port: number) {
		this.baseUrl = `http://${host}:${port}`;
	}

	updateBaseUrl(host: string, port: number): void {
		this.baseUrl = `http://${host}:${port}`;
	}

	async health(): Promise<boolean> {
		try {
			const res = await requestUrl({
				url: `${this.baseUrl}/health`,
				method: "GET",
				throw: false,
			});
			return res.status === 200;
		} catch {
			return false;
		}
	}

	async insertTexts(
		texts: string[],
		fileSources?: string[]
	): Promise<InsertTextsResponse> {
		const body: Record<string, unknown> = { texts };
		if (fileSources) {
			body.file_sources = fileSources;
		}
		const res = await requestUrl({
			url: `${this.baseUrl}/documents/texts`,
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
		return res.json as InsertTextsResponse;
	}

	async uploadFile(
		fileName: string,
		data: ArrayBuffer
	): Promise<UploadResponse> {
		const boundary = `----ObsidiragBoundary${Date.now()}`;
		const encoder = new TextEncoder();

		const header = encoder.encode(
			`--${boundary}\r\n` +
			`Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
			`Content-Type: application/octet-stream\r\n\r\n`
		);
		const footer = encoder.encode(`\r\n--${boundary}--\r\n`);

		const bodyParts = new Uint8Array(
			header.byteLength + data.byteLength + footer.byteLength
		);
		bodyParts.set(header, 0);
		bodyParts.set(new Uint8Array(data), header.byteLength);
		bodyParts.set(footer, header.byteLength + data.byteLength);

		const res = await requestUrl({
			url: `${this.baseUrl}/documents/upload`,
			method: "POST",
			headers: {
				"Content-Type": `multipart/form-data; boundary=${boundary}`,
			},
			body: bodyParts.buffer,
		});
		return res.json as UploadResponse;
	}

	async deleteDocuments(docIds: string[]): Promise<DeleteResponse> {
		const res = await requestUrl({
			url: `${this.baseUrl}/documents/delete_document`,
			method: "DELETE",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ doc_ids: docIds }),
		});
		return res.json as DeleteResponse;
	}

	async listDocumentIds(): Promise<string[]> {
		const res = await requestUrl({
			url: `${this.baseUrl}/documents`,
			method: "GET",
		});
		const data = res.json as { statuses?: Record<string, Array<{ id: string }>> };
		const ids: string[] = [];
		if (data.statuses) {
			for (const docs of Object.values(data.statuses)) {
				for (const doc of docs) {
					ids.push(doc.id);
				}
			}
		}
		return ids;
	}

	async pipelineStatus(): Promise<PipelineStatusResponse> {
		const res = await requestUrl({
			url: `${this.baseUrl}/documents/pipeline_status`,
			method: "GET",
		});
		return res.json as PipelineStatusResponse;
	}

	async waitForPipeline(): Promise<void> {
		const start = Date.now();
		while (Date.now() - start < PIPELINE_POLL_TIMEOUT) {
			try {
				const status = await this.pipelineStatus();
				if (status.remaining_jobs === 0) return;
			} catch {
				// Server might be busy, keep polling
			}
			await sleep(PIPELINE_POLL_INTERVAL);
		}
		console.warn("Obsidirag: Pipeline poll timeout reached");
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
