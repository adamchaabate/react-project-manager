'use strict';

/* =============================================================================
 * MAIN PROCESS: the ONLY place (with preload) that can touch your PC.
 *
 * 🔌 "PC CONNECTION" LEGEND: search for these tags to find the exact lines:
 *   [FS]      → reading / writing folders and files   (Node "fs")
 *   [DIALOG]  → native "choose a folder" window       (Electron "dialog")
 *   [CMD]     → running terminal commands             (Node "child_process")
 *   [BROWSER] → opening the default web browser       (Electron "shell")
 * ========================================================================== */

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fsp = require('node:fs/promises'); // [FS] promise-based file-system API
const { spawn } = require('node:child_process'); // [CMD] lets us run terminal commands
const { getTemplateFiles } = require('./templates/reactReduxTemplate');

// In dev, `npm run dev` sets this variable → we load the Vite dev server.
// In production it is undefined → we load the built dist/index.html file.
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const isDev = Boolean(DEV_SERVER_URL);

let mainWindow = null;

/** Running dev servers: projectPath → { path, child, url, stopping } */
const running = new Map();

/* -------------------------------------------------------------------------- */
/*  SECURITY: only folders chosen by YOU in the native dialog are allowed      */
/* -------------------------------------------------------------------------- */

// The renderer (web page) can never point the app at an arbitrary folder.
// A folder becomes "trusted" only after you pick it in the native dialog.
const trustedRoots = new Set();
const normalize = (p) => path.resolve(p);

function trustRoot(dir) {
  trustedRoots.add(normalize(dir));
}

function assertTrustedRoot(dir) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir) || !trustedRoots.has(normalize(dir))) {
    throw new Error('Folder not authorised. Please pick it with the "Choose folder" button.');
  }
  return normalize(dir);
}

function assertTrustedProject(projectPath) {
  if (typeof projectPath !== 'string' || !path.isAbsolute(projectPath)) {
    throw new Error('Invalid project path.');
  }
  const resolved = normalize(projectPath);
  assertTrustedRoot(path.dirname(resolved)); // its parent must be a trusted folder
  return resolved;
}

/* -------------------------------------------------------------------------- */
/*  Small helpers                                                              */
/* -------------------------------------------------------------------------- */

async function pathExists(target) {
  try {
    await fsp.access(target); // [FS] throws if the path does not exist
    return true;
  } catch {
    return false;
  }
}

async function readPackageJson(projectPath) {
  try {
    const raw = await fsp.readFile(path.join(projectPath, 'package.json'), 'utf8'); // [FS]
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Removes terminal colour codes (e.g. "\u001b[32m") so we can read the text.
const ANSI_PATTERN = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const stripAnsi = (text) => text.replace(ANSI_PATTERN, '');

// Detects the URL printed by Vite, e.g. "Local:   http://localhost:5173/"
const URL_PATTERN = /https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):\d+\/?/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload); // main → renderer (push event)
  }
}

function setStatus(projectPath, status, extra = {}) {
  send('project:status', { path: projectPath, status, url: null, error: null, ...extra });
}

// 🔌 [BROWSER] Opens the default browser: ONLY for local http(s) URLs.
async function openInBrowser(url) {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol) || !LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error('Refusing to open a non-local URL.');
  }
  await shell.openExternal(parsed.href); // [BROWSER] ← THE line that opens your browser
}

/* -------------------------------------------------------------------------- */
/*  [CMD] Terminal commands                                                    */
/* -------------------------------------------------------------------------- */

// 🔌 [CMD] Runs a terminal command inside `cwd`.
// `shell: true` is required on Windows because npm is "npm.cmd".
// SAFETY: `command` is ALWAYS a constant written in this file; user input
// (the project name) is never placed in a command line. It only becomes a folder name.
function spawnShell(command, cwd) {
  return spawn(command, {
    cwd, // the project folder in which the command runs
    shell: true,
    windowsHide: true, // no flashing console window on Windows
    detached: process.platform !== 'win32', // own process group on macOS/Linux (needed to kill the whole tree)
    env: { ...process.env, FORCE_COLOR: '0', BROWSER: 'none' }, // plain text output, no auto-open
    stdio: ['ignore', 'pipe', 'pipe'], // we read stdout/stderr
  });
}

function waitForExit(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => resolve(code));
  });
}

// Keeps the last ~2000 characters of output (used in error messages).
function collectOutput(child, max = 2000) {
  const state = { text: '' };
  const add = (chunk) => {
    state.text = (state.text + stripAnsi(chunk.toString())).slice(-max);
  };
  child.stdout.on('data', add);
  child.stderr.on('data', add);
  return state;
}

async function runToCompletion(command, cwd) {
  const child = spawnShell(command, cwd); // [CMD]
  const output = collectOutput(child);
  const code = await waitForExit(child);
  if (code !== 0) throw new Error(`"${command}" failed:\n${output.text}`);
}

// 🔌 [CMD] Kills the process AND all its children (npm → node → vite).
function killTree(child) {
  if (!child || !child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }); // [CMD]
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM'); // negative PID = the whole process group
    } catch {
      /* already gone */
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  FEATURE 2: List React/Vite projects                                        */
/* -------------------------------------------------------------------------- */

async function listProjects(dir) {
  // 🔌 [FS] Reads the content of the folder (names + "is it a directory?")
  const entries = await fsp.readdir(dir, { withFileTypes: true });

  const projects = await Promise.all(
    entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
      .map(async (e) => {
        const projectPath = path.join(dir, e.name);
        const pkg = await readPackageJson(projectPath); // [FS] reads <project>/package.json
        if (!pkg) return null;

        // A "React/Vite project" = has both `react` and `vite` in its dependencies.
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        if (!deps.react || !deps.vite) return null;

        return {
          name: e.name,
          path: projectPath,
          hasRedux: Boolean(deps['@reduxjs/toolkit']),
          hasDevScript: Boolean(pkg.scripts && pkg.scripts.dev),
          hasNodeModules: await pathExists(path.join(projectPath, 'node_modules')), // [FS]
        };
      })
  );

  return projects.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}

/* -------------------------------------------------------------------------- */
/*  FEATURE 1: Create a Vite + React + Redux Toolkit project                   */
/* -------------------------------------------------------------------------- */

const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,49}$/; // lowercase, digits, - and _ only

async function createProject({ parentDir, name }) {
  const root = assertTrustedRoot(parentDir);
  if (typeof name !== 'string' || !NAME_PATTERN.test(name)) {
    throw new Error('Invalid name: use lowercase letters, digits, "-" or "_" (max 50 chars).');
  }

  const target = path.join(root, name);
  if (await pathExists(target)) throw new Error(`A folder named "${name}" already exists here.`);

  try {
    send('project:create-progress', 'Creating project files…');
    await fsp.mkdir(target, { recursive: true }); // [FS] creates the new project folder

    for (const [relativePath, content] of Object.entries(getTemplateFiles(name))) {
      const file = path.join(target, relativePath);
      await fsp.mkdir(path.dirname(file), { recursive: true }); // [FS] creates src/, src/app/, ...
      await fsp.writeFile(file, content, 'utf8'); // [FS] writes each template file
    }

    send('project:create-progress', 'Installing React, Redux Toolkit… (this can take a minute)');
    await runToCompletion('npm install react react-dom @reduxjs/toolkit react-redux', target); // [CMD]

    send('project:create-progress', 'Installing Vite…');
    await runToCompletion('npm install --save-dev vite @vitejs/plugin-react', target); // [CMD]

    send('project:create-progress', 'Done!');
    return { path: target };
  } catch (err) {
    // Roll back: delete ONLY the folder we just created.
    await fsp.rm(target, { recursive: true, force: true }).catch(() => {}); // [FS]
    throw err;
  }
}

/* -------------------------------------------------------------------------- */
/*  FEATURE 3: Run `npm run dev` and open the browser                          */
/* -------------------------------------------------------------------------- */

function endRun(entry, status, error) {
  if (running.get(entry.path) !== entry) return; // already cleaned up
  running.delete(entry.path);
  setStatus(entry.path, status, error ? { error } : {});
}

async function startProject(entry) {
  const projectPath = entry.path;
  try {
    // 1) Install dependencies first if the project was never installed.
    if (!(await pathExists(path.join(projectPath, 'node_modules')))) {
      setStatus(projectPath, 'installing');
      const install = spawnShell('npm install', projectPath); // [CMD]
      entry.child = install;
      const output = collectOutput(install);
      const code = await waitForExit(install);
      if (entry.stopping) return endRun(entry, 'stopped');
      if (code !== 0) throw new Error('npm install failed:\n' + output.text);
    }
    if (entry.stopping) return endRun(entry, 'stopped');

    // 2) Start the dev server.
    setStatus(projectPath, 'starting');
    const dev = spawnShell('npm run dev', projectPath); // [CMD] ← THE line that runs "npm run dev"
    entry.child = dev;
    const output = collectOutput(dev);

    // 3) Watch the terminal output until Vite prints its URL, then open the browser.
    let urlFound = false;
    let buffer = '';
    const scan = (chunk) => {
      if (urlFound) return;
      buffer += stripAnsi(chunk.toString());
      const match = buffer.match(URL_PATTERN);
      if (!match) return;
      urlFound = true;
      entry.url = match[0];
      setStatus(projectPath, 'running', { url: entry.url });
      openInBrowser(entry.url).catch((err) => console.error('openExternal failed:', err)); // [BROWSER]
    };
    dev.stdout.on('data', scan);
    dev.stderr.on('data', scan);

    dev.once('exit', (code) => {
      if (entry.stopping || code === 0) endRun(entry, 'stopped');
      else endRun(entry, 'error', output.text || `The dev server exited with code ${code}.`);
    });
    dev.once('error', (err) => endRun(entry, 'error', err.message));
  } catch (err) {
    endRun(entry, 'error', err.message);
  }
}

async function runProject(projectPath) {
  const resolved = assertTrustedProject(projectPath);
  if (running.has(resolved)) return { alreadyRunning: true };

  const entry = { path: resolved, child: null, url: null, stopping: false };
  running.set(resolved, entry); // reserve the slot immediately (prevents double clicks)

  const pkg = await readPackageJson(resolved); // [FS]
  if (!pkg || !pkg.scripts || !pkg.scripts.dev) {
    running.delete(resolved);
    throw new Error('This project has no "dev" script in its package.json.');
  }

  startProject(entry); // NOT awaited: progress comes back through 'project:status' events
  return { started: true };
}

function stopProject(projectPath) {
  const entry = running.get(assertTrustedProject(projectPath));
  if (!entry) return;
  entry.stopping = true;
  killTree(entry.child); // [CMD]
}

async function openRunningProject(projectPath) {
  const entry = running.get(assertTrustedProject(projectPath));
  if (!entry || !entry.url) throw new Error('This project is not running.');
  await openInBrowser(entry.url); // [BROWSER] the URL comes from OUR memory, never from the renderer
}

/* -------------------------------------------------------------------------- */
/*  Remember the last chosen folder                                            */
/* -------------------------------------------------------------------------- */

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

async function readSettings() {
  try {
    return JSON.parse(await fsp.readFile(settingsFile(), 'utf8')); // [FS]
  } catch {
    return {};
  }
}

async function writeSettings(settings) {
  await fsp.writeFile(settingsFile(), JSON.stringify(settings, null, 2), 'utf8'); // [FS]
}

/* -------------------------------------------------------------------------- */
/*  IPC: the "doors" that the renderer can knock on (via preload.js)           */
/* -------------------------------------------------------------------------- */

// Wrapper: (1) checks WHO is calling, (2) always replies { ok, data | error }.
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, payload) => {
    if (!mainWindow || event.sender !== mainWindow.webContents) {
      return { ok: false, error: 'Untrusted sender.' };
    }
    try {
      return { ok: true, data: await fn(payload) };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });
}

function registerIpcHandlers() {
  // 🔌 [DIALOG] Native "choose a folder" window
  handle('dialog:select-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose the folder that contains your React projects',
      properties: ['openDirectory', 'createDirectory'], // folders only; allow "New folder"
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const dir = result.filePaths[0];
    trustRoot(dir); // the user explicitly chose it → authorised
    await writeSettings({ ...(await readSettings()), lastDirectory: dir });
    return dir;
  });

  handle('settings:get-last-directory', async () => {
    const { lastDirectory } = await readSettings();
    if (!lastDirectory) return null;
    try {
      const stat = await fsp.stat(lastDirectory); // [FS]
      if (!stat.isDirectory()) return null;
    } catch {
      return null;
    }
    trustRoot(lastDirectory);
    return lastDirectory;
  });

  handle('projects:list', (dir) => listProjects(assertTrustedRoot(dir)));
  handle('projects:create', (payload) => createProject(payload || {}));
  handle('projects:run', (projectPath) => runProject(projectPath));
  handle('projects:stop', (projectPath) => stopProject(projectPath));
  handle('projects:open', (projectPath) => openRunningProject(projectPath));
}

/* -------------------------------------------------------------------------- */
/*  Window + app lifecycle                                                     */
/* -------------------------------------------------------------------------- */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 820,
    minHeight: 560,
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), // the secure bridge
      contextIsolation: true, // renderer JS lives in its own isolated world
      nodeIntegration: false, // renderer CANNOT use require('fs') etc.
      sandbox: false, // extra OS-level restriction for the renderer
    },
  });

  // Security: never open new windows, never navigate away from our own app.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = isDev ? url.startsWith(DEV_SERVER_URL) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  if (isDev) {
    mainWindow.loadURL(DEV_SERVER_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Don't leave orphan dev servers behind when the app quits.
app.on('before-quit', () => {
  for (const entry of running.values()) {
    entry.stopping = true;
    killTree(entry.child);
  }
});
