import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface SkillItem {
  id: string;
  rootId: string;
  folder: string;
  name: string;
  description: string;
  scope: 'global' | 'workspace' | 'builtin';
  scopeLabel: string;
  workspacePath: string | null;
  path: string;
  skillMdPath: string;
  enabled: boolean;
  disabledMode: 'moved' | 'renamed' | null;
  isBuiltin: boolean;
  isSymlink: boolean;
  linkTarget: string | null;
  source: string | null;
  sourceUrl: string | null;
  updateKind: 'cli' | 'git' | null;
  fileCount: number;
}

interface PluginInfo {
  version: string;
  isGitRepo: boolean;
  pluginRoot: string;
  repository: string;
}

interface ScanPayload {
  skills: SkillItem[];
  summary: {
    totalUser: number;
    enabledUser: number;
    disabledUser: number;
    updatableUser?: number;
    totalBuiltin: number;
  };
  pluginInfo?: PluginInfo;
  workspaces: string[];
  scannedAt: string;
}

interface SelfUpdateCheck {
  isGitRepo: boolean;
  currentVersion: string;
  remoteVersion?: string;
  localSha?: string;
  remoteSha?: string;
  upstream?: string;
  behindCount: number;
  hasUpdate: boolean;
  dirty: boolean;
  latestCommitMessage?: string;
  message?: string;
}

type FilterTab = 'user' | 'enabled' | 'disabled' | 'builtin';
type Locale = 'zh' | 'en';

const STRINGS = {
  zh: {
    title: 'Skills Manager',
    loading: '正在加载...',
    scanning: '正在扫描 Skill 目录...',
    subtitle: (u: number, e: number, d: number, b: number) =>
      `已安装 ${u} 个自定义 Skill（${e} 个开启，${d} 个关闭）· 系统内置 ${b} 个`,
    workspacesBtn: '项目目录',
    workspacesTip: '添加项目路径以管理项目级 .agents/skills',
    selfUpdateBtn: '更新插件',
    selfUpdateTip: '检查并更新 Skills Manager 管理器插件本身',
    refreshBtn: '刷新',
    langSwitch: 'EN',
    langSwitchTip: 'Switch to English',
    wsPlaceholder: '输入项目绝对路径（例如 D:\\my-project），自动扫描其中的 .agents/skills',
    wsAddBtn: '添加',
    wsRemoveTip: '移除此项目目录',
    searchPlaceholder: '搜索 Skill 名称、描述或来源...',
    tabInstalled: '已安装',
    tabEnabled: '已开启',
    tabDisabled: '已关闭',
    tabBuiltin: '内置',
    noMatchTitle: '没有匹配的 Skill',
    noDisabledHint: '目前没有被关闭的 Skill。点击列表右侧开关可随时临时停用。',
    noMatchHint: '试试清空搜索词，或点击右上角「项目目录」添加工作区。',
    badgeDisabled: '已关闭',
    badgeLink: '链接',
    badgeLinkTip: (t: string) => `链接目标：${t}`,
    badgeBuiltin: 'Built In',
    badgeReadonly: '只读',
    badgeReadonlyTip: '系统内置 Skill，受保护不可删除',
    noDesc: '（无描述）',
    previewTip: '查看 SKILL.md 与路径',
    updateCliTip: '通过 npx skills 单独更新此 Skill',
    updateGitTip: '通过 git pull 单独更新此 Skill',
    updateDisabledTip: '请先开启此 Skill 再更新',
    toggleOffTip: '点击关闭此 Skill（无损停用）',
    toggleOnTip: '点击重新开启此 Skill',
    deleteLinkTip: '移除链接（保留源目录）',
    deleteTip: '删除此 Skill',
    cancelBtn: '取消',
    closeBtn: '关闭',
    copyPathBtn: '复制路径',
    closeLabel: '关闭',
    emptyFile: '(空文件)',
    confirmDeleteTitle: (name: string) => `确认删除 /${name}？`,
    confirmDeleteLinkIntro: '即将从 Antigravity 移除该 Skill。',
    confirmDeleteLinkCallout: (target: string) =>
      `<strong>安全提示：</strong>这是一个目录链接（Symlink / Junction），删除<strong>只会移除此链接</strong>，不会删除你的原始目录：<br/><code>${target}</code>`,
    confirmDeleteDirIntro: '即将永久删除以下 Skill 文件夹及其全部内容，此操作无法撤销：',
    deletingBtn: '删除中...',
    unlinkBtn: '移除链接',
    permDeleteBtn: '永久删除',
    selfUpdateTitle: '更新 Skills Manager 插件',
    selfUpdateChecking: '正在连接远程 Git 仓库检查更新...',
    selfUpdateNotGit: '当前插件不是通过 git clone 安装的，暂不支持自动拉取更新。如需一键更新，请用 git clone 安装到插件目录。',
    selfUpdateLatest: (ver: string, sha: string) => `当前已是最新版本（v${ver}${sha ? ` · ${sha}` : ''}）。`,
    selfUpdateAvail: (cur: string, rem: string, count: number) =>
      `发现新版本：v${cur} → v${rem}（落后 ${count} 个提交）`,
    selfUpdateLatestCommit: '最新提交',
    selfUpdateDirtyWarn: '检测到插件目录存在未提交的本地修改，请先清理或提交后再更新。',
    selfUpdatePullBtn: '立即更新',
    selfUpdatePullingBtn: '更新中...',
    selfUpdateRecheckBtn: '重新检查',
    selfUpdateDoneServer: (ver: string, sha: string) =>
      `已更新到 v${ver}（${sha}）。因服务端有变动，请刷新 MCP 服务或重启一次 Antigravity 生效。`,
    selfUpdateDoneUi: (ver: string, sha: string) =>
      `已更新到 v${ver}（${sha}）。重新打开此面板即可使用新版界面。`,
    toastCopied: '已复制路径到剪贴板',
    toastCopyFailed: '复制失败，请手动选中复制',
    toastRefreshed: '列表已刷新',
    toastRefreshFailed: '刷新失败',
    toastDisabled: (name: string) => `已关闭 /${name}（新对话生效）`,
    toastEnabled: (name: string) => `已开启 /${name}（新对话生效）`,
    toastToggleFailed: '切换状态失败',
    toastUpdating: (name: string) => `正在更新 /${name}...`,
    toastUpdated: (msg: string) => msg,
    toastUpdateFailed: '更新 Skill 失败',
    toastUnlinked: (name: string) => `已移除链接 /${name}（源目录已保留）`,
    toastDeleted: (name: string) => `已删除 /${name}`,
    toastDeleteFailed: '删除失败',
    toastWsAdded: '已添加项目目录',
    toastWsAddFailed: '添加目录失败',
    toastWsRemoved: '已移除项目目录',
    toastWsRemoveFailed: '移除目录失败',
    toastInitFailed: '初始化连接失败',
    readFailed: '读取失败',
  },
  en: {
    title: 'Skills Manager',
    loading: 'Loading...',
    scanning: 'Scanning skill directories...',
    subtitle: (u: number, e: number, d: number, b: number) =>
      `${u} installed (${e} enabled, ${d} disabled) · ${b} built-in`,
    workspacesBtn: 'Workspaces',
    workspacesTip: 'Add a project path to manage workspace-level .agents/skills',
    selfUpdateBtn: 'Update Plugin',
    selfUpdateTip: 'Check and update the Skills Manager plugin itself',
    refreshBtn: 'Refresh',
    langSwitch: '中',
    langSwitchTip: '切换为中文',
    wsPlaceholder: 'Enter project absolute path (e.g. /path/to/repo) to scan .agents/skills',
    wsAddBtn: 'Add',
    wsRemoveTip: 'Remove workspace from watchlist',
    searchPlaceholder: 'Search skills by name, description, or source...',
    tabInstalled: 'Installed',
    tabEnabled: 'Enabled',
    tabDisabled: 'Disabled',
    tabBuiltin: 'Built-in',
    noMatchTitle: 'No matching skills',
    noDisabledHint: 'No disabled skills right now. Toggle any skill off to pause it non-destructively.',
    noMatchHint: 'Try clearing your search query or add a workspace folder above.',
    badgeDisabled: 'Disabled',
    badgeLink: 'Link',
    badgeLinkTip: (t: string) => `Link target: ${t}`,
    badgeBuiltin: 'Built In',
    badgeReadonly: 'Read-only',
    badgeReadonlyTip: 'Built-in skill cannot be modified or deleted',
    noDesc: '(No description)',
    previewTip: 'Preview SKILL.md & path',
    updateCliTip: 'Update this skill via npx skills',
    updateGitTip: 'Update this skill via git pull',
    updateDisabledTip: 'Enable this skill before updating',
    toggleOffTip: 'Disable skill (non-destructive)',
    toggleOnTip: 'Re-enable skill',
    deleteLinkTip: 'Remove link (preserves source folder)',
    deleteTip: 'Delete skill',
    cancelBtn: 'Cancel',
    closeBtn: 'Close',
    copyPathBtn: 'Copy Path',
    closeLabel: 'Close',
    emptyFile: '(Empty file)',
    confirmDeleteTitle: (name: string) => `Delete /${name}?`,
    confirmDeleteLinkIntro: 'This will remove the skill from Antigravity.',
    confirmDeleteLinkCallout: (target: string) =>
      `<strong>Safe unlink:</strong> This entry is a symlink / junction. Deleting it will <strong>only remove the link</strong> and preserve the target directory:<br/><code>${target}</code>`,
    confirmDeleteDirIntro: 'This will permanently delete the following skill folder and all its files. This cannot be undone:',
    deletingBtn: 'Deleting...',
    unlinkBtn: 'Remove Link',
    permDeleteBtn: 'Delete Permanently',
    selfUpdateTitle: 'Update Skills Manager Plugin',
    selfUpdateChecking: 'Checking Git remote for updates...',
    selfUpdateNotGit: 'This plugin copy was not installed via git clone, so automatic self-update is unavailable.',
    selfUpdateLatest: (ver: string, sha: string) => `You are already up to date (v${ver}${sha ? ` · ${sha}` : ''}).`,
    selfUpdateAvail: (cur: string, rem: string, count: number) =>
      `Update available: v${cur} → v${rem} (${count} new commit${count === 1 ? '' : 's'})`,
    selfUpdateLatestCommit: 'Latest commit',
    selfUpdateDirtyWarn: 'Uncommitted local edits detected in the plugin folder. Commit or discard them before updating.',
    selfUpdatePullBtn: 'Update Now',
    selfUpdatePullingBtn: 'Updating...',
    selfUpdateRecheckBtn: 'Check Again',
    selfUpdateDoneServer: (ver: string, sha: string) =>
      `Updated to v${ver} (${sha}). Refresh the MCP server or restart Antigravity to load server changes.`,
    selfUpdateDoneUi: (ver: string, sha: string) =>
      `Updated to v${ver} (${sha}). Reopen this panel to load the updated UI.`,
    toastCopied: 'Path copied to clipboard',
    toastCopyFailed: 'Copy failed — please copy manually',
    toastRefreshed: 'Skills refreshed',
    toastRefreshFailed: 'Refresh failed',
    toastDisabled: (name: string) => `Disabled /${name} (effective in new chats)`,
    toastEnabled: (name: string) => `Enabled /${name} (effective in new chats)`,
    toastToggleFailed: 'Failed to toggle skill',
    toastUpdating: (name: string) => `Updating /${name}...`,
    toastUpdated: (msg: string) => msg,
    toastUpdateFailed: 'Failed to update skill',
    toastUnlinked: (name: string) => `Unlinked /${name} (source preserved)`,
    toastDeleted: (name: string) => `Deleted /${name}`,
    toastDeleteFailed: 'Delete failed',
    toastWsAdded: 'Workspace added',
    toastWsAddFailed: 'Failed to add workspace',
    toastWsRemoved: 'Workspace removed',
    toastWsRemoveFailed: 'Failed to remove workspace',
    toastInitFailed: 'Failed to connect to host',
    readFailed: 'Failed to read SKILL.md',
  },
} as const;

function detectLocale(hint?: string): Locale {
  const raw = (hint || navigator.language || 'en').toLowerCase();
  return raw.startsWith('zh') ? 'zh' : 'en';
}

const app = new App({ name: 'Skills Manager', version: '1.1.0' }, {});

let locale: Locale = detectLocale();
let localeManuallySet = false;
let payload: ScanPayload = {
  skills: [],
  summary: { totalUser: 0, enabledUser: 0, disabledUser: 0, totalBuiltin: 0 },
  workspaces: [],
  scannedAt: '',
};
let activeTab: FilterTab = 'user';
let searchQuery = '';
let busyIds = new Set<string>();
let updatingIds = new Set<string>();
let isLoading = true;
let showWorkspaceBar = false;
let pendingDelete: SkillItem | null = null;
let toastTimer: number | null = null;

// Self-update modal state
let selfUpdateOpen = false;
let selfUpdatePhase: 'checking' | 'checked' | 'updating' | 'done' | 'error' = 'checking';
let selfUpdateCheck: SelfUpdateCheck | null = null;
let selfUpdateResult: {
  updated: boolean;
  serverChanged: boolean;
  newVersion: string;
  afterSha: string;
  log?: string;
} | null = null;
let selfUpdateError = '';

const rootEl = document.getElementById('app')!;

function t() {
  return STRINGS[locale];
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message: string, isError = false) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = `toast show${isError ? ' error' : ''}`;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.className = 'toast';
  }, 3600);
}

function extractStructured<T>(result: any): T | null {
  if (result?.structuredContent) {
    return result.structuredContent as T;
  }
  return null;
}

function extractErrorText(result: any, fallback: string): string {
  const text = result?.content?.[0]?.text;
  return typeof text === 'string' && text.trim() ? text : fallback;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(t().toastCopied);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(t().toastCopied);
    } catch {
      showToast(t().toastCopyFailed, true);
    }
    document.body.removeChild(ta);
  }
}

async function refreshList(silent = false) {
  isLoading = true;
  render();
  try {
    const res = await app.callServerTool({ name: 'app_list_skills', arguments: {} });
    if (res.isError) {
      showToast(extractErrorText(res, t().toastRefreshFailed), true);
    } else {
      const data = extractStructured<ScanPayload>(res);
      if (data) {
        payload = data;
        if (!silent) showToast(t().toastRefreshed);
      }
    }
  } catch (err: any) {
    showToast(err?.message || t().toastRefreshFailed, true);
  } finally {
    isLoading = false;
    render();
  }
}

async function handleToggle(skill: SkillItem) {
  if (skill.isBuiltin || busyIds.has(skill.id) || updatingIds.has(skill.id)) return;
  busyIds.add(skill.id);
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_toggle_skill',
      arguments: { id: skill.id },
    });
    if (res.isError) {
      showToast(extractErrorText(res, t().toastToggleFailed), true);
    } else {
      const body = extractStructured<{ action: string; skillName: string; data: ScanPayload }>(res);
      if (body?.data) payload = body.data;
      showToast(body?.action === 'disabled' ? t().toastDisabled(skill.name) : t().toastEnabled(skill.name));
    }
  } catch (err: any) {
    showToast(err?.message || t().toastToggleFailed, true);
  } finally {
    busyIds.delete(skill.id);
    render();
  }
}

async function handleUpdateSkill(skill: SkillItem) {
  if (!skill.updateKind || !skill.enabled || updatingIds.has(skill.id) || busyIds.has(skill.id)) return;
  updatingIds.add(skill.id);
  render();
  showToast(t().toastUpdating(skill.name));
  try {
    const res = await app.callServerTool({
      name: 'app_update_skill',
      arguments: { id: skill.id },
    });
    if (res.isError) {
      showToast(extractErrorText(res, t().toastUpdateFailed), true);
    } else {
      const body = extractStructured<{ message: string; data: ScanPayload }>(res);
      if (body?.data) payload = body.data;
      showToast(t().toastUpdated(body?.message || `Updated /${skill.name}`));
    }
  } catch (err: any) {
    showToast(err?.message || t().toastUpdateFailed, true);
  } finally {
    updatingIds.delete(skill.id);
    render();
  }
}

async function openSelfUpdateModal() {
  selfUpdateOpen = true;
  selfUpdatePhase = 'checking';
  selfUpdateCheck = null;
  selfUpdateResult = null;
  selfUpdateError = '';
  renderSelfUpdateModal();

  try {
    const res = await app.callServerTool({ name: 'app_check_self_update', arguments: {} });
    if (res.isError) {
      selfUpdatePhase = 'error';
      selfUpdateError = extractErrorText(res, 'Check failed');
    } else {
      selfUpdateCheck = extractStructured<SelfUpdateCheck>(res);
      selfUpdatePhase = 'checked';
    }
  } catch (err: any) {
    selfUpdatePhase = 'error';
    selfUpdateError = err?.message || 'Check failed';
  }
  renderSelfUpdateModal();
}

async function executeSelfUpdate() {
  selfUpdatePhase = 'updating';
  selfUpdateError = '';
  renderSelfUpdateModal();

  try {
    const res = await app.callServerTool({ name: 'app_self_update', arguments: {} });
    if (res.isError) {
      selfUpdatePhase = 'error';
      selfUpdateError = extractErrorText(res, 'Update failed');
    } else {
      selfUpdateResult = extractStructured(res);
      selfUpdatePhase = 'done';
      if (selfUpdateResult?.newVersion && payload.pluginInfo) {
        payload.pluginInfo.version = selfUpdateResult.newVersion;
        render();
      }
    }
  } catch (err: any) {
    selfUpdatePhase = 'error';
    selfUpdateError = err?.message || 'Update failed';
  }
  renderSelfUpdateModal();
}

async function confirmDelete() {
  if (!pendingDelete) return;
  const target = pendingDelete;
  busyIds.add(target.id);
  renderDeleteModal();
  try {
    const res = await app.callServerTool({
      name: 'app_delete_skill',
      arguments: { id: target.id },
    });
    if (res.isError) {
      showToast(extractErrorText(res, t().toastDeleteFailed), true);
    } else {
      const body = extractStructured<{ removedKind: string; skillName: string; data: ScanPayload }>(res);
      if (body?.data) payload = body.data;
      pendingDelete = null;
      showToast(body?.removedKind === 'symlink' ? t().toastUnlinked(target.name) : t().toastDeleted(target.name));
    }
  } catch (err: any) {
    showToast(err?.message || t().toastDeleteFailed, true);
  } finally {
    busyIds.delete(target.id);
    render();
    renderDeleteModal();
  }
}

async function openPreview(skill: SkillItem) {
  const modal = document.getElementById('preview-modal')!;
  const titleEl = document.getElementById('preview-title')!;
  const pathEl = document.getElementById('preview-path')!;
  const filesEl = document.getElementById('preview-files')!;
  const codeEl = document.getElementById('preview-code')!;
  const copyBtn = document.getElementById('preview-copy-btn') as HTMLButtonElement;

  titleEl.textContent = `/${skill.name}`;
  pathEl.textContent = skill.path;
  filesEl.innerHTML = '';
  codeEl.textContent = t().loading;
  copyBtn.textContent = t().copyPathBtn;
  copyBtn.onclick = () => copyText(skill.path);
  modal.classList.remove('hidden');

  try {
    const res = await app.callServerTool({
      name: 'app_read_skill',
      arguments: { id: skill.id },
    });
    if (res.isError) {
      codeEl.textContent = extractErrorText(res, t().readFailed);
      return;
    }
    const detail = extractStructured<{
      skill: SkillItem;
      content: string;
      files: { name: string; type: string }[];
    }>(res);
    if (!detail) return;
    codeEl.textContent = detail.content || t().emptyFile;
    filesEl.innerHTML = detail.files
      .map((f) => `<span class="badge">${f.type === 'dir' ? '📁' : '📄'} ${escapeHtml(f.name)}</span>`)
      .join('');
  } catch (err: any) {
    codeEl.textContent = err?.message || t().readFailed;
  }
}

async function handleAddWorkspace(wsPath: string) {
  const trimmed = wsPath.trim();
  if (!trimmed) return;
  try {
    const res = await app.callServerTool({
      name: 'app_add_workspace',
      arguments: { workspacePath: trimmed },
    });
    if (res.isError) {
      showToast(extractErrorText(res, t().toastWsAddFailed), true);
      return;
    }
    const body = extractStructured<{ data: ScanPayload }>(res);
    if (body?.data) payload = body.data;
    const input = document.getElementById('ws-input') as HTMLInputElement | null;
    if (input) input.value = '';
    showToast(t().toastWsAdded);
    render();
  } catch (err: any) {
    showToast(err?.message || t().toastWsAddFailed, true);
  }
}

async function handleRemoveWorkspace(wsPath: string) {
  try {
    const res = await app.callServerTool({
      name: 'app_remove_workspace',
      arguments: { workspacePath: wsPath },
    });
    if (res.isError) {
      showToast(extractErrorText(res, t().toastWsRemoveFailed), true);
      return;
    }
    const body = extractStructured<{ data: ScanPayload }>(res);
    if (body?.data) payload = body.data;
    showToast(t().toastWsRemoved);
    render();
  } catch (err: any) {
    showToast(err?.message || t().toastWsRemoveFailed, true);
  }
}

function getFilteredSkills(): SkillItem[] {
  const q = searchQuery.trim().toLowerCase();
  return payload.skills.filter((s) => {
    if (activeTab === 'user' && s.isBuiltin) return false;
    if (activeTab === 'enabled' && (s.isBuiltin || !s.enabled)) return false;
    if (activeTab === 'disabled' && (s.isBuiltin || s.enabled)) return false;
    if (activeTab === 'builtin' && !s.isBuiltin) return false;

    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.folder.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      (s.source && s.source.toLowerCase().includes(q)) ||
      s.scopeLabel.toLowerCase().includes(q)
    );
  });
}

function renderDeleteModal() {
  const backdrop = document.getElementById('delete-modal')!;
  if (!pendingDelete) {
    backdrop.classList.add('hidden');
    return;
  }
  const s = pendingDelete;
  const i18n = t();
  const isDeleting = busyIds.has(s.id);
  const titleEl = document.getElementById('delete-title')!;
  const bodyEl = document.getElementById('delete-body')!;
  const cancelBtn = document.getElementById('delete-cancel-btn') as HTMLButtonElement;
  const confirmBtn = document.getElementById('delete-confirm-btn') as HTMLButtonElement;

  titleEl.textContent = i18n.confirmDeleteTitle(s.name);
  cancelBtn.textContent = i18n.cancelBtn;

  if (s.isSymlink) {
    bodyEl.innerHTML = `
      <p style="margin:0;">${i18n.confirmDeleteLinkIntro}</p>
      <div class="callout callout-info">${i18n.confirmDeleteLinkCallout(escapeHtml(s.linkTarget || s.path))}</div>
    `;
  } else {
    bodyEl.innerHTML = `
      <p style="margin:0;">${i18n.confirmDeleteDirIntro}</p>
      <div class="callout callout-danger"><code>${escapeHtml(s.path)}</code></div>
    `;
  }

  confirmBtn.disabled = isDeleting;
  confirmBtn.textContent = isDeleting ? i18n.deletingBtn : s.isSymlink ? i18n.unlinkBtn : i18n.permDeleteBtn;
  backdrop.classList.remove('hidden');
}

function renderSelfUpdateModal() {
  const backdrop = document.getElementById('self-update-modal')!;
  if (!selfUpdateOpen) {
    backdrop.classList.add('hidden');
    return;
  }
  const i18n = t();
  const titleEl = document.getElementById('self-update-title')!;
  const bodyEl = document.getElementById('self-update-body')!;
  const footerEl = document.getElementById('self-update-footer')!;

  titleEl.textContent = i18n.selfUpdateTitle;

  if (selfUpdatePhase === 'checking') {
    bodyEl.innerHTML = `<p style="margin:0;">${i18n.selfUpdateChecking}</p>`;
    footerEl.innerHTML = `<button class="btn" id="su-close-btn">${i18n.closeBtn}</button>`;
  } else if (selfUpdatePhase === 'error') {
    bodyEl.innerHTML = `<div class="callout callout-danger" style="margin-top:0;">${escapeHtml(selfUpdateError)}</div>`;
    footerEl.innerHTML = `
      <button class="btn" id="su-close-btn">${i18n.closeBtn}</button>
      <button class="btn btn-primary" id="su-recheck-btn">${i18n.selfUpdateRecheckBtn}</button>
    `;
  } else if (selfUpdatePhase === 'checked' && selfUpdateCheck) {
    const c = selfUpdateCheck;
    if (!c.isGitRepo) {
      bodyEl.innerHTML = `<div class="callout callout-info" style="margin-top:0;">${i18n.selfUpdateNotGit}</div>`;
      footerEl.innerHTML = `<button class="btn" id="su-close-btn">${i18n.closeBtn}</button>`;
    } else if (!c.hasUpdate) {
      bodyEl.innerHTML = `<div class="callout callout-success" style="margin-top:0;">${escapeHtml(
        i18n.selfUpdateLatest(c.currentVersion, c.localSha || '')
      )}</div>`;
      footerEl.innerHTML = `
        <button class="btn" id="su-recheck-btn">${i18n.selfUpdateRecheckBtn}</button>
        <button class="btn btn-primary" id="su-close-btn">${i18n.closeBtn}</button>
      `;
    } else {
      const commitLine = c.latestCommitMessage
        ? `<p style="margin:10px 0 0;font-size:13px;color:var(--text-secondary);"><strong>${i18n.selfUpdateLatestCommit}:</strong> ${escapeHtml(c.latestCommitMessage)} (<code>${escapeHtml(c.remoteSha || '')}</code>)</p>`
        : '';
      const dirtyWarn = c.dirty
        ? `<div class="callout callout-danger">${i18n.selfUpdateDirtyWarn}</div>`
        : '';
      bodyEl.innerHTML = `
        <div class="callout callout-info" style="margin-top:0;">
          ${escapeHtml(i18n.selfUpdateAvail(c.currentVersion, c.remoteVersion || c.currentVersion, c.behindCount))}
        </div>
        ${commitLine}
        ${dirtyWarn}
      `;
      footerEl.innerHTML = `
        <button class="btn" id="su-close-btn">${i18n.cancelBtn}</button>
        <button class="btn btn-primary" id="su-pull-btn" ${c.dirty ? 'disabled' : ''}>${i18n.selfUpdatePullBtn}</button>
      `;
    }
  } else if (selfUpdatePhase === 'updating') {
    bodyEl.innerHTML = `<p style="margin:0;">${i18n.selfUpdatePullingBtn}</p>`;
    footerEl.innerHTML = `<button class="btn btn-primary" disabled>${i18n.selfUpdatePullingBtn}</button>`;
  } else if (selfUpdatePhase === 'done' && selfUpdateResult) {
    const r = selfUpdateResult;
    const msg = r.serverChanged
      ? i18n.selfUpdateDoneServer(r.newVersion, r.afterSha)
      : i18n.selfUpdateDoneUi(r.newVersion, r.afterSha);
    const logHtml = r.log ? `<pre class="update-log">${escapeHtml(r.log)}</pre>` : '';
    bodyEl.innerHTML = `<div class="callout callout-success" style="margin-top:0;">${escapeHtml(msg)}</div>${logHtml}`;
    footerEl.innerHTML = `<button class="btn btn-primary" id="su-close-btn">${i18n.closeBtn}</button>`;
  }

  document.getElementById('su-close-btn')?.addEventListener('click', () => {
    selfUpdateOpen = false;
    renderSelfUpdateModal();
  });
  document.getElementById('su-recheck-btn')?.addEventListener('click', () => openSelfUpdateModal());
  document.getElementById('su-pull-btn')?.addEventListener('click', () => executeSelfUpdate());

  backdrop.classList.remove('hidden');
}

function syncStaticLabels() {
  const i18n = t();
  const verEl = document.getElementById('plugin-version');
  const wsBtnLabel = document.getElementById('ws-btn-label');
  const wsBtn = document.getElementById('toggle-ws-btn');
  const selfUpdLabel = document.getElementById('self-update-label');
  const selfUpdBtn = document.getElementById('self-update-btn');
  const refreshLabel = document.getElementById('refresh-btn-label');
  const langBtn = document.getElementById('lang-btn');
  const wsInput = document.getElementById('ws-input') as HTMLInputElement | null;
  const wsSubmit = document.getElementById('ws-submit-btn');
  const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
  const previewCopyBtn = document.getElementById('preview-copy-btn');

  if (verEl) verEl.textContent = `v${payload.pluginInfo?.version || '1.1.0'}`;
  if (wsBtnLabel) wsBtnLabel.textContent = i18n.workspacesBtn;
  if (wsBtn) wsBtn.setAttribute('title', i18n.workspacesTip);
  if (selfUpdLabel) selfUpdLabel.textContent = i18n.selfUpdateBtn;
  if (selfUpdBtn) selfUpdBtn.setAttribute('title', i18n.selfUpdateTip);
  if (refreshLabel) refreshLabel.textContent = i18n.refreshBtn;
  if (langBtn) {
    langBtn.textContent = i18n.langSwitch;
    langBtn.setAttribute('title', i18n.langSwitchTip);
  }
  if (wsInput) wsInput.placeholder = i18n.wsPlaceholder;
  if (wsSubmit) wsSubmit.textContent = i18n.wsAddBtn;
  if (searchInput) searchInput.placeholder = i18n.searchPlaceholder;
  if (previewCopyBtn) previewCopyBtn.textContent = i18n.copyPathBtn;
}

function render() {
  syncStaticLabels();
  const i18n = t();
  const filtered = getFilteredSkills();
  const { totalUser, enabledUser, disabledUser, totalBuiltin } = payload.summary;

  const listHtml =
    isLoading && payload.skills.length === 0
      ? `<div class="empty-state"><strong>${i18n.scanning}</strong></div>`
      : filtered.length === 0
        ? `<div class="empty-state">
            <strong>${i18n.noMatchTitle}</strong>
            <p>${activeTab === 'disabled' ? i18n.noDisabledHint : i18n.noMatchHint}</p>
          </div>`
        : filtered
            .map((s) => {
              const isBusy = busyIds.has(s.id);
              const isUpdating = updatingIds.has(s.id);
              const linkBadge = s.isSymlink
                ? `<span class="badge badge-link" title="${escapeHtml(i18n.badgeLinkTip(s.linkTarget || ''))}">${i18n.badgeLink}</span>`
                : '';
              const sourceBadge = s.source
                ? `<span class="badge badge-source">${escapeHtml(s.source)}</span>`
                : '';
              const disabledBadge =
                !s.enabled && !s.isBuiltin
                  ? `<span class="badge badge-disabled">${i18n.badgeDisabled}</span>`
                  : '';
              const scopeBadge = s.isBuiltin
                ? `<span class="badge badge-builtin">${i18n.badgeBuiltin}</span>`
                : `<span class="badge">${escapeHtml(s.scopeLabel)}</span>`;

              const updateBtnHtml =
                !s.isBuiltin && s.updateKind
                  ? `<button
                      class="icon-btn update"
                      data-action="update"
                      data-id="${escapeHtml(s.id)}"
                      ${isBusy || isUpdating || !s.enabled ? 'disabled' : ''}
                      title="${escapeHtml(
                        !s.enabled
                          ? i18n.updateDisabledTip
                          : s.updateKind === 'cli'
                            ? i18n.updateCliTip
                            : i18n.updateGitTip
                      )}"
                    >
                      <svg class="${isUpdating ? 'spinning' : ''}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
                    </button>`
                  : '';

              const rightControls = s.isBuiltin
                ? `
                  <button class="icon-btn" data-action="preview" data-id="${escapeHtml(s.id)}" title="${escapeHtml(i18n.previewTip)}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  </button>
                  <span class="badge badge-builtin" title="${escapeHtml(i18n.badgeReadonlyTip)}">${i18n.badgeReadonly}</span>
                `
                : `
                  <button class="icon-btn" data-action="preview" data-id="${escapeHtml(s.id)}" title="${escapeHtml(i18n.previewTip)}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  </button>
                  ${updateBtnHtml}
                  <button
                    class="switch${s.enabled ? ' checked' : ''}"
                    role="switch"
                    aria-checked="${s.enabled}"
                    data-action="toggle"
                    data-id="${escapeHtml(s.id)}"
                    ${isBusy || isUpdating ? 'disabled' : ''}
                    title="${escapeHtml(s.enabled ? i18n.toggleOffTip : i18n.toggleOnTip)}"
                  >
                    <span class="switch-thumb"></span>
                  </button>
                  <button
                    class="icon-btn danger"
                    data-action="delete"
                    data-id="${escapeHtml(s.id)}"
                    ${isBusy || isUpdating ? 'disabled' : ''}
                    title="${escapeHtml(s.isSymlink ? i18n.deleteLinkTip : i18n.deleteTip)}"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                  </button>
                `;

              return `
                <div class="skill-row${!s.enabled ? ' is-disabled' : ''}">
                  <div class="skill-info">
                    <div class="skill-title-line">
                      <span class="skill-name" data-action="preview" data-id="${escapeHtml(s.id)}">/${escapeHtml(s.name)}</span>
                      ${scopeBadge}
                      ${disabledBadge}
                      ${linkBadge}
                      ${sourceBadge}
                    </div>
                    <div class="skill-desc" title="${escapeHtml(s.description)}">${escapeHtml(s.description || i18n.noDesc)}</div>
                    <div class="skill-meta" title="${escapeHtml(s.path)}">${escapeHtml(s.path)}</div>
                  </div>
                  <div class="skill-actions">${rightControls}</div>
                </div>
              `;
            })
            .join('');

  const wsChips = payload.workspaces.length
    ? `<div class="workspace-chips">
        ${payload.workspaces
          .map(
            (w) => `<span class="workspace-chip">
              <span>${escapeHtml(w)}</span>
              <button data-remove-ws="${escapeHtml(w)}" title="${escapeHtml(i18n.wsRemoveTip)}">×</button>
            </span>`
          )
          .join('')}
      </div>`
    : '';

  const subtitleEl = document.getElementById('header-subtitle');
  if (subtitleEl) {
    subtitleEl.textContent = i18n.subtitle(totalUser, enabledUser, disabledUser, totalBuiltin);
  }

  const tabsEl = document.getElementById('tabs');
  if (tabsEl) {
    const tabDefs: { key: FilterTab; label: string; count: number }[] = [
      { key: 'user', label: i18n.tabInstalled, count: totalUser },
      { key: 'enabled', label: i18n.tabEnabled, count: enabledUser },
      { key: 'disabled', label: i18n.tabDisabled, count: disabledUser },
      { key: 'builtin', label: i18n.tabBuiltin, count: totalBuiltin },
    ];
    tabsEl.innerHTML = tabDefs
      .map(
        (tab) => `<button class="tab-btn${activeTab === tab.key ? ' active' : ''}" data-tab="${tab.key}">
          ${tab.label} <span class="tab-count">${tab.count}</span>
        </button>`
      )
      .join('');
  }

  const wsBar = document.getElementById('workspace-bar');
  if (wsBar) {
    wsBar.className = `workspace-bar${showWorkspaceBar ? '' : ' hidden'}`;
    const chipsContainer = document.getElementById('ws-chips');
    if (chipsContainer) chipsContainer.innerHTML = wsChips;
  }

  const refreshIcon = document.getElementById('refresh-icon');
  if (refreshIcon) {
    refreshIcon.setAttribute('class', isLoading ? 'spinning' : '');
  }

  const listEl = document.getElementById('skill-list');
  if (listEl) {
    listEl.innerHTML = listHtml;
  }
}

function mountShell() {
  const i18n = t();
  rootEl.innerHTML = `
    <div class="app-shell">
      <div class="header">
        <div class="header-title-group">
          <h1>${i18n.title} <span class="version-pill" id="plugin-version">v1.1.0</span></h1>
          <p class="header-subtitle" id="header-subtitle">${i18n.loading}</p>
        </div>
        <div class="header-actions">
          <button class="btn" id="self-update-btn" title="${escapeHtml(i18n.selfUpdateTip)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span id="self-update-label">${i18n.selfUpdateBtn}</span>
          </button>
          <button class="btn" id="toggle-ws-btn" title="${escapeHtml(i18n.workspacesTip)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>
            <span id="ws-btn-label">${i18n.workspacesBtn}</span>
          </button>
          <button class="btn" id="refresh-btn">
            <svg id="refresh-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            <span id="refresh-btn-label">${i18n.refreshBtn}</span>
          </button>
          <button class="btn btn-lang" id="lang-btn" title="${escapeHtml(i18n.langSwitchTip)}">${i18n.langSwitch}</button>
        </div>
      </div>

      <div class="workspace-bar hidden" id="workspace-bar">
        <form class="workspace-form" id="ws-form">
          <input type="text" class="workspace-input" id="ws-input" placeholder="${escapeHtml(i18n.wsPlaceholder)}" />
          <button type="submit" class="btn btn-primary" id="ws-submit-btn">${i18n.wsAddBtn}</button>
        </form>
        <div id="ws-chips"></div>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <svg class="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" class="search-input" id="search-input" placeholder="${escapeHtml(i18n.searchPlaceholder)}" />
        </div>
        <div class="tabs" id="tabs"></div>
      </div>

      <div class="skill-list" id="skill-list"></div>
    </div>

    <div class="modal-backdrop hidden" id="delete-modal">
      <div class="modal">
        <div class="modal-header">
          <h2 id="delete-title"></h2>
          <button class="icon-btn" id="delete-close-btn" aria-label="${escapeHtml(i18n.closeLabel)}">✕</button>
        </div>
        <div class="modal-body" id="delete-body"></div>
        <div class="modal-footer">
          <button class="btn" id="delete-cancel-btn">${i18n.cancelBtn}</button>
          <button class="btn btn-danger" id="delete-confirm-btn"></button>
        </div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="self-update-modal">
      <div class="modal">
        <div class="modal-header">
          <h2 id="self-update-title"></h2>
          <button class="icon-btn" id="self-update-x-btn" aria-label="${escapeHtml(i18n.closeLabel)}">✕</button>
        </div>
        <div class="modal-body" id="self-update-body"></div>
        <div class="modal-footer" id="self-update-footer"></div>
      </div>
    </div>

    <div class="modal-backdrop hidden" id="preview-modal">
      <div class="modal modal-lg">
        <div class="modal-header">
          <h2 id="preview-title"></h2>
          <button class="icon-btn" id="preview-close-btn" aria-label="${escapeHtml(i18n.closeLabel)}">✕</button>
        </div>
        <div class="modal-body">
          <div class="preview-meta">
            <span class="preview-path" id="preview-path"></span>
            <button class="btn" id="preview-copy-btn" style="height:26px;font-size:12px;">${i18n.copyPathBtn}</button>
          </div>
          <div class="preview-files" id="preview-files"></div>
          <pre class="preview-code" id="preview-code"></pre>
        </div>
      </div>
    </div>

    <div class="toast" id="toast"></div>
  `;

  document.getElementById('refresh-btn')!.addEventListener('click', () => refreshList(false));
  document.getElementById('self-update-btn')!.addEventListener('click', () => openSelfUpdateModal());
  document.getElementById('lang-btn')!.addEventListener('click', () => {
    localeManuallySet = true;
    locale = locale === 'zh' ? 'en' : 'zh';
    render();
    renderDeleteModal();
    renderSelfUpdateModal();
  });

  document.getElementById('toggle-ws-btn')!.addEventListener('click', () => {
    showWorkspaceBar = !showWorkspaceBar;
    render();
    if (showWorkspaceBar) document.getElementById('ws-input')?.focus();
  });

  document.getElementById('ws-form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('ws-input') as HTMLInputElement;
    handleAddWorkspace(input.value);
  });

  document.getElementById('ws-chips')!.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-remove-ws]');
    if (btn?.dataset.removeWs) handleRemoveWorkspace(btn.dataset.removeWs);
  });

  document.getElementById('search-input')!.addEventListener('input', (e) => {
    searchQuery = (e.target as HTMLInputElement).value;
    render();
  });

  document.getElementById('tabs')!.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (btn?.dataset.tab) {
      activeTab = btn.dataset.tab as FilterTab;
      render();
    }
  });

  document.getElementById('skill-list')!.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;
    const skill = payload.skills.find((s) => s.id === id);
    if (!skill) return;

    if (action === 'toggle') handleToggle(skill);
    else if (action === 'update') handleUpdateSkill(skill);
    else if (action === 'delete') {
      pendingDelete = skill;
      renderDeleteModal();
    } else if (action === 'preview') openPreview(skill);
  });

  const closeDelete = () => {
    if (pendingDelete && busyIds.has(pendingDelete.id)) return;
    pendingDelete = null;
    renderDeleteModal();
  };
  document.getElementById('delete-close-btn')!.addEventListener('click', closeDelete);
  document.getElementById('delete-cancel-btn')!.addEventListener('click', closeDelete);
  document.getElementById('delete-confirm-btn')!.addEventListener('click', confirmDelete);
  document.getElementById('delete-modal')!.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeDelete();
  });

  const closeSelfUpdate = () => {
    if (selfUpdatePhase === 'updating') return;
    selfUpdateOpen = false;
    renderSelfUpdateModal();
  };
  document.getElementById('self-update-x-btn')!.addEventListener('click', closeSelfUpdate);
  document.getElementById('self-update-modal')!.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeSelfUpdate();
  });

  const closePreview = () => document.getElementById('preview-modal')!.classList.add('hidden');
  document.getElementById('preview-close-btn')!.addEventListener('click', closePreview);
  document.getElementById('preview-modal')!.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePreview();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDelete();
      closeSelfUpdate();
      closePreview();
    }
  });
}

function applyHostContext(ctx: any) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.locale && !localeManuallySet) {
    const nextLocale = detectLocale(ctx.locale);
    if (nextLocale !== locale) {
      locale = nextLocale;
      render();
    }
  }
}

app.ontoolinput = () => {
  isLoading = true;
  render();
};

app.ontoolresult = (result: any) => {
  const data = extractStructured<ScanPayload>(result);
  if (data && Array.isArray(data.skills)) {
    payload = data;
    isLoading = false;
    render();
  }
};

app.onhostcontextchanged = (ctx: any) => applyHostContext(ctx);

async function init() {
  mountShell();
  render();

  await app.connect();
  applyHostContext(app.getHostContext());

  window.setTimeout(() => {
    if (isLoading && payload.skills.length === 0) {
      refreshList(true);
    }
  }, 450);
}

init().catch((err) => {
  isLoading = false;
  render();
  showToast(err?.message || t().toastInitFailed, true);
});
