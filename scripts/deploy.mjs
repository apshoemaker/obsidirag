/**
 * Copies production build artifacts to the Obsidian vault plugin directory.
 * Reads OBSIDIAN_VAULT_PATH from .env and plugin id from manifest.json.
 */
import { copyFileSync, readFileSync, existsSync, mkdirSync } from "fs";
import { join, resolve } from "path";
import { homedir } from "os";

const envContents = readFileSync(".env", "utf-8");
const match = envContents.match(/^OBSIDIAN_VAULT_PATH=(.+)$/m);
if (!match) {
	console.error("No OBSIDIAN_VAULT_PATH found in .env");
	process.exit(1);
}

const vaultPath = match[1].trim().replace(/^~/, homedir());
const pluginId = JSON.parse(readFileSync("manifest.json", "utf-8")).id;
const pluginDir = resolve(join(vaultPath, ".obsidian", "plugins", pluginId));

if (!existsSync(pluginDir)) {
	mkdirSync(pluginDir, { recursive: true });
}

for (const file of ["main.js", "manifest.json", "styles.css"]) {
	if (existsSync(file)) {
		copyFileSync(file, join(pluginDir, file));
		console.log(`  Copied ${file}`);
	}
}

console.log(`Deployed to ${pluginDir}`);
