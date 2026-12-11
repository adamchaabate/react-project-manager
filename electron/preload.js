'use strict';

/* =============================================================================
 * PRELOAD: the secure bridge between the web page and the main process.
 *
 * The React UI has NO access to Node.js. The ONLY things it can do are the
 * functions listed in `exposeInMainWorld` below, nothing else.
 *
 * ⚠️  We never expose `ipcRenderer` itself (that would let the page call ANY
 *     channel). We expose small, named functions instead.
 *
 * This file does not touch your PC directly. Each line below *asks* main.js to do it:
 * ========================================================================== */

const { contextBridge, ipcRenderer } = require('electron');

// Sends a request to main.js and waits for the answer.
// main.js always replies { ok: true, data } or { ok: false, error }.
async function call(channel, payload) {
  const response = await ipcRenderer.invoke(channel, payload);
  if (!response.ok) throw new Error(response.error);
  return response.data;
}

// Subscribe to events pushed by main.js. Returns an "unsubscribe" function.
function subscribe(channel, callback) {
  const listener = (_event, data) => callback(data); // the raw `event` is NOT leaked to the page
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

// The page will see this as `window.api`
contextBridge.exposeInMainWorld('api', {
  // 🔌 [DIALOG] → main.js runs dialog.showOpenDialog(...)
  selectFolder: () => call('dialog:select-folder'),

  // [FS] → main.js reads settings.json in the app's data folder
  getLastDirectory: () => call('settings:get-last-directory'),

  // 🔌 [FS] → main.js runs fs.readdir(...) + reads each package.json
  listProjects: (directory) => call('projects:list', directory),

  // 🔌 [FS] + [CMD] → main.js writes the template files and runs "npm install ..."
  createProject: ({ parentDir, name }) => call('projects:create', { parentDir, name }),

  // 🔌 [CMD] → main.js spawns "npm run dev", then [BROWSER] shell.openExternal(url)
  runProject: (projectPath) => call('projects:run', projectPath),

  // 🔌 [CMD] → main.js kills the dev-server process tree
  stopProject: (projectPath) => call('projects:stop', projectPath),

  // 🔌 [BROWSER] → main.js re-opens the URL it remembers for that project
  openProject: (projectPath) => call('projects:open', projectPath),

  // Live events pushed by main.js: installing / starting / running(url) / error / stopped
  onProjectStatus: (callback) => subscribe('project:status', callback),
  onCreateProgress: (callback) => subscribe('project:create-progress', callback),
});
