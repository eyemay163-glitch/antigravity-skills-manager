import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const APP_URI = 'ui://skills-manager/app.html';

function resolveAppHtmlPath() {
  const sameDir = path.join(__dirname, 'app.html');
  if (fs.existsSync(sameDir)) return sameDir;
  return path.join(PLUGIN_ROOT, 'dist', 'app.html');
}

function getDataDir() {
  const arg = process.argv.find((a) => a.startsWith('--data-dir='));
  if (arg) {
    const val = arg.slice('--data-dir='.length).trim();
    if (val && !val.includes('${PLUGIN_DATA}')) {
      return val;
    }
  }
  return path.join(PLUGIN_ROOT, '.data');
}

const DATA_DIR = getDataDir();
const STATE_PATH = path.join(DATA_DIR, 'state.json');

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
      const workspaces = Array.isArray(parsed.workspaces)
        ? parsed.workspaces.filter((w) => typeof w === 'string' && w.trim().length > 0)
        : [];
      return { workspaces: Array.from(new Set(workspaces)) };
    }
  } catch {
    // Ignore malformed state
  }
  return { workspaces: [] };
}

function saveState(state) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function stripQuotes(str) {
  if ((str.startsWith('"') && str.endsWith('"')) || (str.startsWith("'") && str.endsWith("'"))) {
    return str.slice(1, -1).trim();
  }
  return str.trim();
}

function parseFrontmatter(markdown) {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) {
    return { name: '', description: '' };
  }
  const lines = match[1].split('\n');
  let name = '';
  let description = '';

  for (let i = 0; i < lines.length; i++) {
    const keyMatch = lines[i].match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!keyMatch) continue;
    const key = keyMatch[1];
    const rawVal = keyMatch[2].trim();

    if (key === 'name') {
      name = stripQuotes(rawVal);
    } else if (key === 'description') {
      if (rawVal === '>' || rawVal === '>-' || rawVal === '|' || rawVal === '|-') {
        const block = [];
        let j = i + 1;
        while (j < lines.length && (/^\s+/.test(lines[j]) || lines[j].trim() === '')) {
          block.push(lines[j].trim());
          j++;
        }
        description = block.filter(Boolean).join(' ').trim();
        i = j - 1;
      } else {
        description = stripQuotes(rawVal);
      }
    }
  }
  return { name, description };
}

function loadSkillLock() {
  const lockPath = path.join(os.homedir(), '.agents', '.skill-lock.json');
  try {
    if (fs.existsSync(lockPath)) {
      const data = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      return { path: lockPath, data };
    }
  } catch {
    // Ignore parse error
  }
  return { path: lockPath, data: null };
}

function removeFromSkillLock(folderName) {
  const lock = loadSkillLock();
  if (!lock.data || !lock.data.skills || !Object.prototype.hasOwnProperty.call(lock.data.skills, folderName)) {
    return false;
  }
  delete lock.data.skills[folderName];
  fs.writeFileSync(lock.path, JSON.stringify(lock.data, null, 2), 'utf8');
  return true;
}

function buildRoots(extraWorkspaces = []) {
  const home = os.homedir();
  const roots = [
    {
      id: 'global-agents',
      scope: 'global',
      scopeLabel: 'Global (.agents)',
      baseDir: path.join(home, '.agents'),
      activeDir: path.join(home, '.agents', 'skills'),
      disabledDir: path.join(home, '.agents', '.skills-disabled'),
      isBuiltin: false,
      lockAware: true,
    },
    {
      id: 'global-gemini-config',
      scope: 'global',
      scopeLabel: 'Global (Gemini Config)',
      baseDir: path.join(home, '.gemini', 'config'),
      activeDir: path.join(home, '.gemini', 'config', 'skills'),
      disabledDir: path.join(home, '.gemini', 'config', '.skills-disabled'),
      isBuiltin: false,
      lockAware: false,
    },
    {
      id: 'global-antigravity',
      scope: 'global',
      scopeLabel: 'Global (Antigravity)',
      baseDir: path.join(home, '.gemini', 'antigravity'),
      activeDir: path.join(home, '.gemini', 'antigravity', 'skills'),
      disabledDir: path.join(home, '.gemini', 'antigravity', '.skills-disabled'),
      isBuiltin: false,
      lockAware: false,
    },
  ];

  const seenWs = new Set();
  for (const rawWs of extraWorkspaces) {
    if (!rawWs || typeof rawWs !== 'string') continue;
    const wsPath = path.resolve(rawWs.trim());
    const key = wsPath.toLowerCase();
    if (seenWs.has(key) || !fs.existsSync(wsPath)) continue;
    seenWs.add(key);

    const wsName = path.basename(wsPath) || wsPath;
    for (const folderName of ['.agents', '.agent', '_agents', '_agent']) {
      const baseDir = path.join(wsPath, folderName);
      const activeDir = path.join(baseDir, 'skills');
      const disabledDir = path.join(baseDir, '.skills-disabled');
      if (fs.existsSync(activeDir) || fs.existsSync(disabledDir)) {
        roots.push({
          id: `ws-${Buffer.from(baseDir.toLowerCase()).toString('base64url')}`,
          scope: 'workspace',
          scopeLabel: `Workspace (${wsName}/${folderName})`,
          workspacePath: wsPath,
          baseDir,
          activeDir,
          disabledDir,
          isBuiltin: false,
          lockAware: false,
        });
      }
    }
  }

  const builtinActive = path.join(home, '.gemini', 'antigravity', 'builtin', 'skills');
  if (fs.existsSync(builtinActive)) {
    roots.push({
      id: 'builtin',
      scope: 'builtin',
      scopeLabel: 'Built In',
      baseDir: path.join(home, '.gemini', 'antigravity', 'builtin'),
      activeDir: builtinActive,
      disabledDir: null,
      isBuiltin: true,
      lockAware: false,
    });
  }

  return roots;
}

function inspectSkillEntry(root, entryName, dirPath, isFromDisabledDir, lockSkills) {
  let lstat;
  try {
    lstat = fs.lstatSync(dirPath);
  } catch {
    return null;
  }

  const isSymlink = lstat.isSymbolicLink();
  let linkTarget = null;
  let isDirectory = lstat.isDirectory();

  if (isSymlink) {
    try {
      linkTarget = fs.readlinkSync(dirPath);
    } catch {
      linkTarget = null;
    }
    try {
      const targetStat = fs.statSync(dirPath);
      isDirectory = targetStat.isDirectory();
    } catch {
      isDirectory = false;
    }
  }

  if (!isDirectory && !isSymlink) return null;

  const skillMdPath = path.join(dirPath, 'SKILL.md');
  const skillMdDisabledPath = path.join(dirPath, 'SKILL.md.disabled');
  const hasSkillMd = fs.existsSync(skillMdPath);
  const hasDisabledMd = fs.existsSync(skillMdDisabledPath);

  if (!hasSkillMd && !hasDisabledMd) {
    return null;
  }

  const mdFile = hasSkillMd ? skillMdPath : skillMdDisabledPath;
  let content = '';
  try {
    content = fs.readFileSync(mdFile, 'utf8');
  } catch {
    content = '';
  }

  const fm = parseFrontmatter(content);
  const enabled = !isFromDisabledDir && hasSkillMd;
  const disabledMode = enabled ? null : isFromDisabledDir ? 'moved' : 'renamed';

  const lockEntry = root.lockAware && lockSkills ? lockSkills[entryName] : null;
  const id = `${root.id}::${isFromDisabledDir ? 'disabled' : 'active'}::${entryName}`;

  let fileCount = 0;
  try {
    fileCount = fs.readdirSync(dirPath).length;
  } catch {
    fileCount = 0;
  }

  return {
    id,
    rootId: root.id,
    folder: entryName,
    name: fm.name || entryName,
    description: fm.description || '',
    scope: root.scope,
    scopeLabel: root.scopeLabel,
    workspacePath: root.workspacePath || null,
    path: dirPath,
    skillMdPath: mdFile,
    enabled,
    disabledMode,
    isBuiltin: root.isBuiltin,
    isSymlink,
    linkTarget,
    source: lockEntry?.source || null,
    sourceUrl: lockEntry?.sourceUrl || null,
    fileCount,
  };
}

function scanAllSkills(extraWorkspace) {
  const state = loadState();
  const workspaces = [...state.workspaces];
  if (extraWorkspace && typeof extraWorkspace === 'string' && extraWorkspace.trim()) {
    workspaces.push(extraWorkspace.trim());
  }

  const roots = buildRoots(workspaces);
  const lock = loadSkillLock();
  const lockSkills = lock.data?.skills || {};
  const skills = [];

  for (const root of roots) {
    if (root.activeDir && fs.existsSync(root.activeDir)) {
      let entries = [];
      try {
        entries = fs.readdirSync(root.activeDir);
      } catch {
        entries = [];
      }
      for (const entry of entries) {
        if (entry.startsWith('.')) continue;
        const item = inspectSkillEntry(root, entry, path.join(root.activeDir, entry), false, lockSkills);
        if (item) skills.push(item);
      }
    }

    if (!root.isBuiltin && root.disabledDir && fs.existsSync(root.disabledDir)) {
      let entries = [];
      try {
        entries = fs.readdirSync(root.disabledDir);
      } catch {
        entries = [];
      }
      for (const entry of entries) {
        if (entry.startsWith('.')) continue;
        const item = inspectSkillEntry(root, entry, path.join(root.disabledDir, entry), true, lockSkills);
        if (item) skills.push(item);
      }
    }
  }

  const scopeRank = { global: 0, workspace: 1, builtin: 2 };
  skills.sort((a, b) => {
    const r = (scopeRank[a.scope] ?? 9) - (scopeRank[b.scope] ?? 9);
    if (r !== 0) return r;
    return a.name.localeCompare(b.name);
  });

  const userSkills = skills.filter((s) => !s.isBuiltin);
  const summary = {
    totalUser: userSkills.length,
    enabledUser: userSkills.filter((s) => s.enabled).length,
    disabledUser: userSkills.filter((s) => !s.enabled).length,
    totalBuiltin: skills.filter((s) => s.isBuiltin).length,
  };

  return {
    skills,
    summary,
    workspaces: state.workspaces,
    scannedAt: new Date().toISOString(),
  };
}

function toggleSkillById(skillId) {
  const snapshot = scanAllSkills();
  const target = snapshot.skills.find((s) => s.id === skillId);
  if (!target) {
    throw new Error('Skill not found. It may have been moved or removed.');
  }
  if (target.isBuiltin) {
    throw new Error('Built-in skills are read-only and cannot be modified.');
  }

  const roots = buildRoots(snapshot.workspaces);
  const root = roots.find((r) => r.id === target.rootId);
  if (!root || root.isBuiltin) {
    throw new Error('Skill root is not editable.');
  }

  if (target.enabled) {
    fs.mkdirSync(root.disabledDir, { recursive: true });
    const dst = path.join(root.disabledDir, target.folder);
    if (fs.existsSync(dst)) {
      throw new Error(`Disabled backup already exists at ${dst}. Resolve conflict manually.`);
    }
    fs.renameSync(target.path, dst);
    return {
      action: 'disabled',
      skillName: target.name,
      message: `Disabled /${target.name}`,
      data: scanAllSkills(),
    };
  }

  if (target.disabledMode === 'renamed') {
    const oldMd = path.join(target.path, 'SKILL.md.disabled');
    const newMd = path.join(target.path, 'SKILL.md');
    if (fs.existsSync(oldMd) && !fs.existsSync(newMd)) {
      fs.renameSync(oldMd, newMd);
    }
  } else {
    fs.mkdirSync(root.activeDir, { recursive: true });
    const dst = path.join(root.activeDir, target.folder);
    if (fs.existsSync(dst)) {
      throw new Error(`An active skill already exists at ${dst}.`);
    }
    fs.renameSync(target.path, dst);
    const oldMd = path.join(dst, 'SKILL.md.disabled');
    const newMd = path.join(dst, 'SKILL.md');
    if (fs.existsSync(oldMd) && !fs.existsSync(newMd)) {
      fs.renameSync(oldMd, newMd);
    }
  }

  return {
    action: 'enabled',
    skillName: target.name,
    message: `Enabled /${target.name}`,
    data: scanAllSkills(),
  };
}

function deleteSkillById(skillId) {
  const snapshot = scanAllSkills();
  const target = snapshot.skills.find((s) => s.id === skillId);
  if (!target) {
    throw new Error('Skill not found. It may have already been deleted.');
  }
  if (target.isBuiltin) {
    throw new Error('Built-in skills cannot be deleted.');
  }

  const lstat = fs.lstatSync(target.path);
  let removedKind = 'directory';

  if (lstat.isSymbolicLink()) {
    removedKind = 'symlink';
    try {
      fs.unlinkSync(target.path);
    } catch (err) {
      if (err && (err.code === 'EPERM' || err.code === 'EISDIR')) {
        fs.rmdirSync(target.path);
      } else {
        throw err;
      }
    }
  } else {
    fs.rmSync(target.path, { recursive: true, force: true });
  }

  let lockCleaned = false;
  if (target.rootId === 'global-agents') {
    lockCleaned = removeFromSkillLock(target.folder);
  }

  const note =
    removedKind === 'symlink' && target.linkTarget
      ? `Removed link for /${target.name} (source preserved at ${target.linkTarget})`
      : `Deleted /${target.name}`;

  return {
    action: 'deleted',
    skillName: target.name,
    removedKind,
    lockCleaned,
    message: note,
    data: scanAllSkills(),
  };
}

function readSkillDetailById(skillId) {
  const snapshot = scanAllSkills();
  const target = snapshot.skills.find((s) => s.id === skillId);
  if (!target) {
    throw new Error('Skill not found.');
  }

  let content = '';
  try {
    content = fs.readFileSync(target.skillMdPath, 'utf8');
  } catch (err) {
    content = `(Unable to read SKILL.md: ${err.message})`;
  }

  const files = [];
  try {
    const entries = fs.readdirSync(target.path, { withFileTypes: true });
    for (const e of entries) {
      files.push({
        name: e.name,
        type: e.isDirectory() ? 'dir' : 'file',
      });
    }
    files.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
  } catch {
    // Ignore
  }

  return {
    skill: target,
    content,
    files,
  };
}

function addWorkspacePath(wsPath) {
  if (!wsPath || typeof wsPath !== 'string' || !wsPath.trim()) {
    throw new Error('Workspace path is required.');
  }
  const resolved = path.resolve(wsPath.trim());
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Directory not found: ${resolved}`);
  }
  const state = loadState();
  if (!state.workspaces.some((w) => w.toLowerCase() === resolved.toLowerCase())) {
    state.workspaces.push(resolved);
    saveState(state);
  }
  return {
    message: `Added workspace ${resolved}`,
    data: scanAllSkills(),
  };
}

function removeWorkspacePath(wsPath) {
  const resolved = path.resolve(String(wsPath || '').trim()).toLowerCase();
  const state = loadState();
  state.workspaces = state.workspaces.filter((w) => path.resolve(w).toLowerCase() !== resolved);
  saveState(state);
  return {
    message: 'Removed workspace from watchlist',
    data: scanAllSkills(),
  };
}

const server = new Server(
  {
    name: 'antigravity-skills-manager',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: APP_URI,
        name: 'Skills Manager UI',
        description: 'Interactive manager for Antigravity skills',
        mimeType: 'text/html;profile=mcp-app',
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_URI) {
    throw new Error(`Unknown resource: ${request.params.uri}`);
  }
  const html = fs.readFileSync(resolveAppHtmlPath(), 'utf8');
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'open_skills_manager',
        title: 'Skills Manager',
        description:
          'Open the interactive Skills Manager panel to view all installed Antigravity skills, toggle them on/off, preview SKILL.md, or safely delete them.',
        inputSchema: {
          type: 'object',
          properties: {
            workspacePath: {
              type: 'string',
              description: 'Optional project workspace directory path to include in the scan.',
            },
          },
        },
        _meta: {
          ui: {
            resourceUri: APP_URI,
          },
          'com.google.antigravity/ui': {
            entrypoints: [
              { type: 'global', title: 'Skills Manager' },
              { type: 'aux_pane', title: 'Skills Manager' },
            ],
          },
        },
      },
      {
        name: 'app_list_skills',
        title: 'List Skills (App)',
        description: 'Refresh and list all installed skills across global, workspace, and built-in directories.',
        inputSchema: {
          type: 'object',
          properties: {
            workspacePath: { type: 'string' },
          },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'app_toggle_skill',
        title: 'Toggle Skill (App)',
        description: 'Enable or disable an installed user skill without deleting its files.',
        inputSchema: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string' } },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'app_delete_skill',
        title: 'Delete Skill (App)',
        description: 'Delete an installed user skill directory or unlink a symlinked skill safely.',
        inputSchema: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string' } },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'app_read_skill',
        title: 'Read Skill Detail (App)',
        description: 'Read SKILL.md contents and directory listing for preview.',
        inputSchema: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string' } },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'app_add_workspace',
        title: 'Add Workspace (App)',
        description: 'Register a project workspace folder to scan for project-level skills.',
        inputSchema: {
          type: 'object',
          required: ['workspacePath'],
          properties: { workspacePath: { type: 'string' } },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
      {
        name: 'app_remove_workspace',
        title: 'Remove Workspace (App)',
        description: 'Remove a project workspace folder from the scan list.',
        inputSchema: {
          type: 'object',
          required: ['workspacePath'],
          properties: { workspacePath: { type: 'string' } },
        },
        _meta: { ui: { visibility: ['app'] } },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  try {
    if (name === 'open_skills_manager') {
      const data = scanAllSkills(args.workspacePath);
      const userList = data.skills
        .filter((s) => !s.isBuiltin)
        .map((s) => `- /${s.name} [${s.enabled ? 'enabled' : 'disabled'}] (${s.scopeLabel})`)
        .join('\n');
      const text =
        `Skills Manager opened. Found ${data.summary.totalUser} user skills ` +
        `(${data.summary.enabledUser} enabled, ${data.summary.disabledUser} disabled) ` +
        `and ${data.summary.totalBuiltin} built-in skills.` +
        (userList ? `\n\n${userList}` : '');
      return {
        content: [{ type: 'text', text }],
        structuredContent: data,
      };
    }

    if (name === 'app_list_skills') {
      const data = scanAllSkills(args.workspacePath);
      return {
        content: [{ type: 'text', text: `Loaded ${data.skills.length} skills.` }],
        structuredContent: data,
      };
    }

    if (name === 'app_toggle_skill') {
      const res = toggleSkillById(args.id);
      return {
        content: [{ type: 'text', text: res.message }],
        structuredContent: res,
      };
    }

    if (name === 'app_delete_skill') {
      const res = deleteSkillById(args.id);
      return {
        content: [{ type: 'text', text: res.message }],
        structuredContent: res,
      };
    }

    if (name === 'app_read_skill') {
      const res = readSkillDetailById(args.id);
      return {
        content: [{ type: 'text', text: `Loaded detail for ${res.skill.name}` }],
        structuredContent: res,
      };
    }

    if (name === 'app_add_workspace') {
      const res = addWorkspacePath(args.workspacePath);
      return {
        content: [{ type: 'text', text: res.message }],
        structuredContent: res,
      };
    }

    if (name === 'app_remove_workspace') {
      const res = removeWorkspacePath(args.workspacePath);
      return {
        content: [{ type: 'text', text: res.message }],
        structuredContent: res,
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
    };
  }
});

// Clean exit when Antigravity closes or disables the plugin
function shutdown() {
  process.exit(0);
}
process.stdin.on('end', shutdown);
process.stdin.on('close', shutdown);
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

const transport = new StdioServerTransport();
await server.connect(transport);
