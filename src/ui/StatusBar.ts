import { Plugin } from "obsidian";
import { ServerStatus, IndexingStatus } from "../types";

export class StatusBar {
	private el: HTMLElement;
	private dotEl: HTMLElement;
	private textEl: HTMLElement;
	private serverStatus: ServerStatus = "stopped";
	private indexingStatus: IndexingStatus = "idle";

	constructor(plugin: Plugin) {
		this.el = plugin.addStatusBarItem();
		this.el.addClass("obsidirag-status");

		this.dotEl = this.el.createEl("span", { cls: "obsidirag-status-dot" });
		this.textEl = this.el.createEl("span");

		this.render();
	}

	setServerStatus(status: ServerStatus): void {
		this.serverStatus = status;
		this.render();
	}

	setIndexingStatus(status: IndexingStatus): void {
		this.indexingStatus = status;
		this.render();
	}

	private render(): void {
		// Remove all dot modifier classes
		this.dotEl.removeClass(
			"obsidirag-status-dot--green",
			"obsidirag-status-dot--yellow",
			"obsidirag-status-dot--red",
			"obsidirag-status-dot--blue"
		);

		if (this.indexingStatus === "indexing") {
			this.dotEl.addClass("obsidirag-status-dot--blue");
			this.textEl.setText("Obsidirag: Indexing...");
			return;
		}

		switch (this.serverStatus) {
			case "running":
				this.dotEl.addClass("obsidirag-status-dot--green");
				this.textEl.setText("Obsidirag: Ready");
				break;
			case "starting":
				this.dotEl.addClass("obsidirag-status-dot--yellow");
				this.textEl.setText("Obsidirag: Starting...");
				break;
			case "error":
				this.dotEl.addClass("obsidirag-status-dot--red");
				this.textEl.setText("Obsidirag: Error");
				break;
			case "stopped":
			default:
				this.dotEl.addClass("obsidirag-status-dot--red");
				this.textEl.setText("Obsidirag: Stopped");
				break;
		}
	}
}
