// Netlify build plugin. Build plugins can read Netlify Blobs but the build
// command can't, so this copies the saved settings into a file that
// `next build` reads (see readBuildSnapshot in lib/storage/netlify.ts).
import { writeFile } from "node:fs/promises";
import { getStore } from "@netlify/blobs";

// Keep in sync with lib/storage/netlify.ts and lib/storage/proxied.ts.
const STORE_NAME = "surprise-countdown";
const CONFIG_KEY = "config/site.json";
const SNAPSHOT_FILE = ".netlify-site-config.json";

export const onPreBuild = async () => {
  try {
    const stored = await getStore({ name: STORE_NAME, consistency: "strong" }).get(CONFIG_KEY, { type: "json" });
    await writeFile(SNAPSHOT_FILE, JSON.stringify(stored ?? null));
    console.log(stored ? "Loaded the saved settings for the prerendered page." : "No saved settings yet, using defaults.");
  } catch (error) {
    // Never fail the deploy over this: the page loads the settings on its own
    // about a minute after the deploy.
    console.warn(`Could not read the saved settings: ${error instanceof Error ? error.message : error}`);
  }
};
