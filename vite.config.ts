import path from "path"
import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync } from "node:fs"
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
 * licenses.txt: the notices of everybody whose work is in the game. The code part is made from what is
 * really in this build (so it can't go out of date), with each package's own license text, as the
 * MIT and similar licenses ask; the models and music are listed after it.
 */
function licenses(): Plugin {
  return {
    name: "licenses",
    apply: "build",
    generateBundle(_opts, bundle) {
      const dirs = new Map<string, string>();
      for (const c of Object.values(bundle)) {
        if (c.type !== "chunk") continue;
        for (const id of Object.keys(c.modules)) {
          const m = /^\0?(.*\/node_modules\/((?:@[^/]+\/)?[^/]+))\//.exec(id.replace(/\\/g, "/"));
          if (m) dirs.set(m[2], m[1]);
        }
      }
      // (some packages arrive with others already baked in, which the list above can't see: peerjs has two, and three.js the meshopt decoder)
      const modules = path.join(__dirname, "node_modules");
      for (const dir of [...dirs.values()]) {
        const deps = (JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")) as { dependencies?: Record<string, string> }).dependencies ?? {};
        for (const d of Object.keys(deps)) {
          // (its own copy first: another package may have a different version of it at the top)
          const at = [path.join(dir, "node_modules", d), path.join(modules, d)].find((q) => existsSync(path.join(q, "package.json")));
          if (at && !dirs.has(d)) dirs.set(d, at);
        }
      }
      if (dirs.has("three") && existsSync(path.join(modules, "meshoptimizer"))) dirs.set("meshoptimizer", path.join(modules, "meshoptimizer"));
      const parts = [...dirs].sort(([a], [b]) => a.localeCompare(b)).map(([name, dir]) => {
        const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")) as { version: string; license?: string; homepage?: string };
        const file = readdirSync(dir).find((f) => /^licen[cs]e(\.|-|$)/i.test(f));
        return `${"=".repeat(78)}\n${name} ${pkg.version} (${pkg.license ?? "see below"})\n${"=".repeat(78)}\n${file ? readFileSync(path.join(dir, file), "utf8").trim() : `License: ${pkg.license}. ${pkg.homepage ?? ""}`}\n`;
      });
      const head = `Shine Like Stars: the work of others in this game\n\nShine Like Stars itself is not free software: see the LICENSE file that came with it.\n\n3D MODELS\nPeople, animals, cars, buildings, trees and boats: Quaternius (quaternius.com), CC0 (public domain).\nThe helicopter: see models/vehicles/LICENSE.txt.\nTheir notices are in models/LICENSE-*.txt.\n\nMUSIC\nAbstraction / Tallbeard Studios, CC0 (public domain): music/LICENSE-Abstraction.txt.\n\nLETTERING\nFredoka, SIL Open Font License 1.1:\n\n${readFileSync(path.join(__dirname, "src/fonts/LICENSE-Fredoka.txt"), "utf8").trim()}\n\nBIBLE VERSES\nKing James Version.\n\nCODE\n${parts.length} packages, each under its own license:\n\n`;
      this.emitFile({ type: "asset", fileName: "licenses.txt", source: head + parts.join("\n") });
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
  plugins: [react(), gameBuildOutput(), adsTxt(), offline(), licenses()],
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
