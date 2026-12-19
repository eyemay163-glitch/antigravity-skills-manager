import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.join(__dirname, 'dist');
fs.mkdirSync(distDir, { recursive: true });

// 1. Bundle self-contained single-file UI (dist/app.html)
const uiResult = await esbuild.build({
  entryPoints: [path.join(__dirname, 'src', 'ui', 'app.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
});

const bundledUiJs = uiResult.outputFiles[0].text;
const css = fs.readFileSync(path.join(__dirname, 'src', 'ui', 'styles.css'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Skills Manager</title>
  <style>${css}</style>
</head>
<body>
  <div id="app"></div>
  <script>${bundledUiJs.replace(/<\/script>/gi, '<\\/script>')}</script>
</body>
</html>`;

const appHtmlOut = path.join(distDir, 'app.html');
fs.writeFileSync(appHtmlOut, html, 'utf8');

// 2. Bundle zero-dependency MCP server (dist/server.mjs)
const serverOut = path.join(distDir, 'server.mjs');
await esbuild.build({
  entryPoints: [path.join(__dirname, 'src', 'server.mjs')],
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  target: ['node20'],
  outfile: serverOut,
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
});

const htmlKb = (fs.statSync(appHtmlOut).size / 1024).toFixed(1);
const srvKb = (fs.statSync(serverOut).size / 1024).toFixed(1);
console.log(`Built dist/app.html (${htmlKb} KB) and dist/server.mjs (${srvKb} KB)`);
