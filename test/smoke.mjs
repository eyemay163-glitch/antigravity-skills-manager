import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

// Copy ONLY the zero-dependency dist files into an isolated temp folder (no node_modules!)
const isolatedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sm-isolated-'));
const isolatedDist = path.join(isolatedRoot, 'dist');
fs.mkdirSync(isolatedDist, { recursive: true });
fs.copyFileSync(path.join(repoRoot, 'dist', 'server.mjs'), path.join(isolatedDist, 'server.mjs'));
fs.copyFileSync(path.join(repoRoot, 'dist', 'app.html'), path.join(isolatedDist, 'app.html'));

const child = spawn(
  process.execPath,
  [path.join(isolatedDist, 'server.mjs'), `--data-dir=${path.join(isolatedRoot, 'data')}`],
  { stdio: ['pipe', 'pipe', 'pipe'] }
);

let buf = '';
const pending = new Map();
child.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8');
  let idx;
  while ((idx = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve } = pending.get(msg.id);
      pending.delete(msg.id);
      resolve(msg);
    }
  }
});
child.stderr.on('data', (d) => process.stderr.write(d));

let nextId = 1;
function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), 5000);
    pending.set(id, {
      resolve: (m) => {
        clearTimeout(timer);
        resolve(m);
      },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

try {
  const initRes = await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'smoke-test', version: '1.0.0' },
  });
  if (initRes.result?.serverInfo?.name !== 'antigravity-skills-manager') {
    throw new Error('Unexpected serverInfo');
  }

  const toolsRes = await rpc('tools/list');
  const openTool = toolsRes.result.tools.find((t) => t.name === 'open_skills_manager');
  if (!openTool?._meta?.ui?.resourceUri) throw new Error('Missing MCP App resourceUri metadata');

  const resRead = await rpc('resources/read', { uri: 'ui://skills-manager/app.html' });
  const content = resRead.result?.contents?.[0];
  if (content?.mimeType !== 'text/html;profile=mcp-app' || !content?.text?.includes('<div id="app">')) {
    throw new Error('Invalid UI HTML resource');
  }

  // Test workspace-scoped toggle & delete in an isolated temp workspace
  const fakeWs = path.join(isolatedRoot, 'fake-workspace');
  const fakeSkillDir = path.join(fakeWs, '.agents', 'skills', 'demo-skill');
  fs.mkdirSync(fakeSkillDir, { recursive: true });
  fs.writeFileSync(
    path.join(fakeSkillDir, 'SKILL.md'),
    '---\nname: demo-skill\ndescription: Temporary test skill\n---\n# Demo\n',
    'utf8'
  );

  await rpc('tools/call', { name: 'app_add_workspace', arguments: { workspacePath: fakeWs } });
  const listRes = await rpc('tools/call', { name: 'app_list_skills', arguments: {} });
  const demo = listRes.result.structuredContent.skills.find((s) => s.folder === 'demo-skill');
  if (!demo || !demo.enabled) throw new Error('Workspace skill not discovered as enabled');

  const offRes = await rpc('tools/call', { name: 'app_toggle_skill', arguments: { id: demo.id } });
  const demoOff = offRes.result.structuredContent.data.skills.find((s) => s.folder === 'demo-skill');
  if (!demoOff || demoOff.enabled) throw new Error('Failed to disable skill');

  const onRes = await rpc('tools/call', { name: 'app_toggle_skill', arguments: { id: demoOff.id } });
  const demoOn = onRes.result.structuredContent.data.skills.find((s) => s.folder === 'demo-skill');
  if (!demoOn || !demoOn.enabled) throw new Error('Failed to re-enable skill');

  const readRes = await rpc('tools/call', { name: 'app_read_skill', arguments: { id: demoOn.id } });
  if (!readRes.result.structuredContent.content.includes('# Demo')) throw new Error('Failed to read SKILL.md');

  const delRes = await rpc('tools/call', { name: 'app_delete_skill', arguments: { id: demoOn.id } });
  const demoAfterDel = delRes.result.structuredContent.data.skills.find((s) => s.folder === 'demo-skill');
  if (demoAfterDel || fs.existsSync(fakeSkillDir)) throw new Error('Failed to delete skill');

  const t0 = Date.now();
  const exitCode = await new Promise((resolve) => {
    child.on('exit', (code) => resolve(code));
    child.stdin.end();
  });
  const elapsed = Date.now() - t0;
  if (exitCode !== 0) throw new Error(`Expected exit code 0, got ${exitCode}`);

  console.log(`ALL SMOKE TESTS PASSED (zero-node_modules dist bundle, clean EOF exit in ${elapsed}ms)`);
} finally {
  fs.rmSync(isolatedRoot, { recursive: true, force: true });
}
