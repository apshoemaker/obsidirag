import esbuild from "esbuild";
import process from "process";
import builtins from "builtin-modules";
import { copyFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join, resolve } from "path";
import { homedir } from "os";

const prod = process.argv[2] === "production";

// --- Resolve dev output directory from .env ---
let devOutDir = null;

if (!prod) {
	try {
		const envContents = readFileSync(".env", "utf-8");
		const match = envContents.match(/^OBSIDIAN_VAULT_PATH=(.+)$/m);
		if (match) {
			const vaultPath = match[1].trim().replace(/^~/, homedir());
			const pluginId = JSON.parse(readFileSync("manifest.json", "utf-8")).id;
			devOutDir = resolve(join(vaultPath, ".obsidian", "plugins", pluginId));

			if (!existsSync(devOutDir)) {
				mkdirSync(devOutDir, { recursive: true });
			}
		}
	} catch {
		// No .env file or malformed — fall back to project root
	}

	if (!devOutDir) {
		console.warn(
			"[obsidirag] No OBSIDIAN_VAULT_PATH in .env — dev build will output to project root.\n" +
			"Create a .env file with: OBSIDIAN_VAULT_PATH=~/path/to/vault"
		);
	}
}

// --- esbuild plugin to copy static assets + touch .hotreload ---
const copyPlugin = {
	name: "copy-to-vault",
	setup(build) {
		build.onEnd((result) => {
			if (result.errors.length > 0 || !devOutDir) return;

			for (const file of ["manifest.json", "styles.css"]) {
				try {
					copyFileSync(file, join(devOutDir, file));
				} catch {
					// styles.css might not exist yet
				}
			}

			const hotreloadPath = join(devOutDir, ".hotreload");
			if (!existsSync(hotreloadPath)) {
				writeFileSync(hotreloadPath, "");
			}

			console.log("[obsidirag] Synced to vault plugin dir");
		});
	},
};

// --- Build config ---
const outfile = devOutDir ? join(devOutDir, "main.js") : "main.js";

const context = await esbuild.context({
	entryPoints: ["src/main.ts"],
	bundle: true,
	external: [
		"obsidian",
		"electron",
		"@codemirror/autocomplete",
		"@codemirror/collab",
		"@codemirror/commands",
		"@codemirror/language",
		"@codemirror/lint",
		"@codemirror/search",
		"@codemirror/state",
		"@codemirror/view",
		"@lezer/common",
		"@lezer/highlight",
		"@lezer/lr",
		...builtins,
	],
	format: "cjs",
	target: "es2020",
	logLevel: "info",
	sourcemap: prod ? false : "inline",
	treeShaking: true,
	outfile,
	plugins: devOutDir ? [copyPlugin] : [],
});

if (prod) {
	await context.rebuild();
	process.exit(0);
} else {
	await context.watch();
}
