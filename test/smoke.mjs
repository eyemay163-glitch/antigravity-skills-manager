import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

function gitSync(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sm-test-'));

// 1. Set up a local bare git remote for the plugin itself (to test check_self_update + self_update end-to-end!)
const pluginRemote = path.join(tempBase, 'plugin-remote.git');
const pluginSeed = path.join(tempBase, 'plugin-seed');
const isolatedPlugin = path.join(tempBase, 'isolated-plugin');

fs.mkdirSync(pluginRemote, { recursive: true });
gitSync(['init', '--bare', '-b', 'main'], pluginRemote);

fs.mkdirSync(path.join(pluginSeed, 'dist'), { recursive: true });
fs.copyFileSync(path.join(repoRoot, 'plugin.json'), path.join(pluginSeed, 'plugin.json'));
fs.copyFileSync(path.join(repoRoot, 'dist', 'server.mjs'), path.join(pluginSeed, 'dist', 'server.mjs'));
fs.copyFileSync(path.join(repoRoot, 'dist', 'app.html'), path.join(pluginSeed, 'dist', 'app.html'));
gitSync(['init'], pluginSeed);
gitSync(['branch', '-M', 'main'], pluginSeed);
gitSync(['config', 'user.name', 'Test'], pluginSeed);
gitSync(['config', 'user.email', 'test@example.com'], pluginSeed);
gitSync(['add', '.'], pluginSeed);
gitSync(['commit', '-m', 'chore: v1.1.0 baseline'], pluginSeed);
gitSync(['remote', 'add', 'origin', pluginRemote], pluginSeed);
gitSync(['push', '-u', 'origin', 'main'], pluginSeed);

// Clone the plugin (zero node_modules!)
gitSync(['clone', pluginRemote, isolatedPlugin], tempBase);

// Push a simulated v1.1.1 release to pluginRemote
const bumpedManifest = JSON.parse(fs.readFileSync(path.join(pluginSeed, 'plugin.json'), 'utf8'));
bumpedManifest.version = '1.1.1';
fs.writeFileSync(path.join(pluginSeed, 'plugin.json'), JSON.stringify(bumpedManifest, null, 2), 'utf8');
gitSync(['add', 'plugin.json'], pluginSeed);
gitSync(['commit', '-m', 'chore: bump version to 1.1.1'], pluginSeed);
gitSync(['push', 'origin', 'main'], pluginSeed);

// 2. Set up a local bare git remote for a git-cloned workspace skill (to test per-skill update!)
const skillRemote = path.join(tempBase, 'skill-remote.git');
const skillSeed = path.join(tempBase, 'skill-seed');
const fakeWs = path.join(tempBase, 'fake-workspace');
const fakeSkillDir = path.join(fakeWs, '.agents', 'skills', 'git-demo-skill');

fs.mkdirSync(skillRemote, { recursive: true });
gitSync(['init', '--bare', '-b', 'main'], skillRemote);

fs.mkdirSync(skillSeed, { recursive: true });
fs.writeFileSync(
  path.join(skillSeed, 'SKILL.md'),
  '---\nname: git-demo-skill\ndescription: Version 1 description\n---\n# Demo v1\n',
  'utf8'
);
gitSync(['init'], skillSeed);
gitSync(['branch', '-M', 'main'], skillSeed);
gitSync(['config', 'user.name', 'Test'], skillSeed);
gitSync(['config', 'user.email', 'test@example.com'], skillSeed);
gitSync(['add', '.'], skillSeed);
gitSync(['commit', '-m', 'feat: demo skill v1'], skillSeed);
gitSync(['remote', 'add', 'origin', skillRemote], skillSeed);
gitSync(['push', '-u', 'origin', 'main'], skillSeed);

fs.mkdirSync(path.dirname(fakeSkillDir), { recursive: true });
gitSync(['clone', skillRemote, fakeSkillDir], tempBase);

// Push v2 commit to skillRemote
fs.writeFileSync(
  path.join(skillSeed, 'SKILL.md'),
  '---\nname: git-demo-skill\ndescription: Version 2 updated description\n---\n# Demo v2\n',
  'utf8'
);
gitSync(['add', 'SKILL.md'], skillSeed);
gitSync(['commit', '-m', 'feat: update demo skill to v2'], skillSeed);
gitSync(['push', 'origin', 'main'], skillSeed);

// Launch the zero-dependency isolated plugin server
const child = spawn(
  process.execPath,
  [path.join(isolatedPlugin, 'dist', 'server.mjs'), `--data-dir=${path.join(tempBase, 'data')}`],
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
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), 15000);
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
    clientInfo: { name: 'smoke-test', version: '1.1.0' },
  });
  if (initRes.result?.serverInfo?.name !== 'antigravity-skills-manager') {
    throw new Error('Unexpected serverInfo');
  }

  const toolsRes = await rpc('tools/list');
  const toolNames = toolsRes.result.tools.map((t) => t.name);
  for (const required of ['open_skills_manager', 'app_update_skill', 'app_check_self_update', 'app_self_update']) {
    if (!toolNames.includes(required)) throw new Error(`Missing tool: ${required}`);
  }

  const resRead = await rpc('resources/read', { uri: 'ui://skills-manager/app.html' });
  const content = resRead.result?.contents?.[0];
  if (content?.mimeType !== 'text/html;profile=mcp-app' || !content?.text?.includes('<div id="app">')) {
    throw new Error('Invalid UI HTML resource');
  }

  // Test per-skill git update
  await rpc('tools/call', { name: 'app_add_workspace', arguments: { workspacePath: fakeWs } });
  const listRes = await rpc('tools/call', { name: 'app_list_skills', arguments: {} });
  const demo = listRes.result.structuredContent.skills.find((s) => s.folder === 'git-demo-skill');
  if (!demo || demo.updateKind !== 'git') throw new Error('Git skill not detected as updatable');

  const updRes = await rpc('tools/call', { name: 'app_update_skill', arguments: { id: demo.id } });
  if (updRes.result.isError) throw new Error(`app_update_skill failed: ${updRes.result.content[0].text}`);
  const demoV2 = updRes.result.structuredContent.data.skills.find((s) => s.folder === 'git-demo-skill');
  if (!demoV2?.description.includes('Version 2')) {
    throw new Error(`Expected updated v2 description, got: ${demoV2?.description}`);
  }

  // Test toggle off/on + read + delete
  const offRes = await rpc('tools/call', { name: 'app_toggle_skill', arguments: { id: demoV2.id } });
  const demoOff = offRes.result.structuredContent.data.skills.find((s) => s.folder === 'git-demo-skill');
  if (!demoOff || demoOff.enabled) throw new Error('Failed to disable skill');

  const onRes = await rpc('tools/call', { name: 'app_toggle_skill', arguments: { id: demoOff.id } });
  const demoOn = onRes.result.structuredContent.data.skills.find((s) => s.folder === 'git-demo-skill');
  if (!demoOn || !demoOn.enabled) throw new Error('Failed to re-enable skill');

  const readRes = await rpc('tools/call', { name: 'app_read_skill', arguments: { id: demoOn.id } });
  if (!readRes.result.structuredContent.content.includes('# Demo v2')) throw new Error('Read SKILL.md mismatch');

  const delRes = await rpc('tools/call', { name: 'app_delete_skill', arguments: { id: demoOn.id } });
  const demoAfterDel = delRes.result.structuredContent.data.skills.find((s) => s.folder === 'git-demo-skill');
  if (demoAfterDel || fs.existsSync(fakeSkillDir)) throw new Error('Failed to delete skill');

  // Test plugin self-update check + pull
  const checkRes = await rpc('tools/call', { name: 'app_check_self_update', arguments: {} });
  if (checkRes.result.isError) throw new Error(`check_self_update failed: ${checkRes.result.content[0].text}`);
  const checkData = checkRes.result.structuredContent;
  if (!checkData.hasUpdate || checkData.behindCount !== 1 || checkData.remoteVersion !== '1.1.1') {
    throw new Error(`Unexpected check_self_update result: ${JSON.stringify(checkData)}`);
  }

  const selfUpdRes = await rpc('tools/call', { name: 'app_self_update', arguments: {} });
  if (selfUpdRes.result.isError) throw new Error(`self_update failed: ${selfUpdRes.result.content[0].text}`);
  const selfUpdData = selfUpdRes.result.structuredContent;
  if (!selfUpdData.updated || selfUpdData.newVersion !== '1.1.1') {
    throw new Error(`Unexpected self_update result: ${JSON.stringify(selfUpdData)}`);
  }

  // Test clean EOF exit
  const t0 = Date.now();
  const exitCode = await new Promise((resolve) => {
    child.on('exit', (code) => resolve(code));
    child.stdin.end();
  });
  const elapsed = Date.now() - t0;
  if (exitCode !== 0) throw new Error(`Expected exit code 0, got ${exitCode}`);

  console.log(
    `ALL V1.1 SMOKE TESTS PASSED (per-skill git update + plugin self-update 1.1.0->1.1.1 + zero-node_modules + EOF exit in ${elapsed}ms)`
  );
} finally {
  fs.rmSync(tempBase, { recursive: true, force: true });
}
