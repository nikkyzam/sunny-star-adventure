import path from "path"
import { createHash } from "node:crypto"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import gameBuildOutput from "./scripts/build-output"

/** With an AdSense publisher ID set, write the ads.txt that AdSense asks for (see MONETIZATION.md). */
function adsTxt(): Plugin {
  return {
    name: "ads-txt",
    generateBundle() {
      const id = process.env.VITE_ADSENSE_CLIENT;
      if (process.env.VITE_ADS !== "adsense" || !id) return;
      this.emitFile({ type: "asset", fileName: "ads.txt", source: `google.com, ${id.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n` });
    },
  };
}

/**
 * The offline helper (sw.js): once the game has been opened, it keeps a copy of the game so it
 * starts without the internet (handy in church halls and on car journeys). The game's own files
 * are saved straight away; models, music and pictures are saved the first time they're used.
 * Each build gets its own name, so a new version replaces the old copy. Game portals (Poki,
 * CrazyGames) host the game themselves, so their builds don't get one.
 */
function offline(): Plugin {
  return {
    name: "offline-sw",
    apply: "build",
    generateBundle(_opts, bundle) {
      if (/^(poki|crazygames)$/.test(process.env.VITE_ADS ?? "")) return;
      const core = ["./", "index.html", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
        ...Object.keys(bundle).filter((f) => /\.(js|css|woff2?|png|svg|jpg|webp)$/.test(f))];
      const version = createHash("sha256").update(core.join("|")).digest("hex").slice(0, 10);
      const sw = `// Shine Like Stars offline helper (made at build time by vite.config.ts)
const CACHE = "sls-${version}";
const CORE = ${JSON.stringify(core)};
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("sls-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || req.headers.has("range")) return;
  if (req.mode === "navigate") {
    // the page itself: the newest copy when online, the saved one when not
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put("./", copy)); return r; }).catch(() => caches.match("./")));
    return;
  }
  // everything else: the saved copy if there is one, else fetch it and save it for next time
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && r.status === 200) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  })));
});
`;
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), gameBuildOutput(), adsTxt(), offline()],
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
