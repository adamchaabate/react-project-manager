import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

/* ----------------------------- Async thunks ------------------------------- */
// Every `window.api.*` call goes through preload.js → main.js (see electron/).

export const loadProjects = createAsyncThunk('projects/load', async (directory) => {
  const items = await window.api.listProjects(directory);
  return { directory, items };
});

// Native folder dialog, then load the projects of the chosen folder.
export const chooseDirectory = createAsyncThunk(
  'projects/chooseDirectory',
  async (_, { dispatch }) => {
    const directory = await window.api.selectFolder();
    if (directory) await dispatch(loadProjects(directory));
    return directory;
  }
);

// On startup: reopen the folder used last time (if it still exists).
export const restoreLastDirectory = createAsyncThunk(
  'projects/restoreLastDirectory',
  async (_, { dispatch }) => {
    const directory = await window.api.getLastDirectory();
    if (directory) await dispatch(loadProjects(directory));
  }
);

export const createProject = createAsyncThunk(
  'projects/create',
  async (name, { getState, dispatch }) => {
    const { directory } = getState().projects;
    const result = await window.api.createProject({ parentDir: directory, name });
    await dispatch(loadProjects(directory)); // refresh the list
    return result;
  }
);

export const runProject = createAsyncThunk('projects/run', (projectPath) =>
  window.api.runProject(projectPath)
);
export const stopProject = createAsyncThunk('projects/stop', (projectPath) =>
  window.api.stopProject(projectPath)
);
export const openProjectInBrowser = createAsyncThunk('projects/open', (projectPath) =>
  window.api.openProject(projectPath)
);

/* --------------------------------- Slice ---------------------------------- */

const initialState = {
  directory: null, // chosen parent folder
  items: [], // [{ name, path, hasRedux, hasDevScript, hasNodeModules }]
  listStatus: 'idle', // 'idle' | 'loading' | 'succeeded' | 'failed'
  listError: null,

  createStatus: 'idle', // 'idle' | 'creating' | 'succeeded' | 'failed'
  createError: null,
  createProgress: null, // text shown while creating

  // Per-project runtime info, keyed by project path:
  // { status: 'installing' | 'starting' | 'running' | 'error', url, error }
  runtime: {},
};

const projectsSlice = createSlice({
  name: 'projects',
  initialState,
  reducers: {
    // Dispatched when main.js pushes a 'project:status' event.
    projectStatusChanged(state, { payload }) {
      const { path, status, url, error } = payload;
      if (status === 'stopped') {
        delete state.runtime[path]; // back to idle
      } else {
        state.runtime[path] = { status, url: url ?? null, error: error ?? null };
      }
    },
    createProgressChanged(state, { payload }) {
      state.createProgress = payload;
    },
    dismissCreateError(state) {
      state.createError = null;
      state.createStatus = 'idle';
    },
    dismissRuntimeError(state, { payload: path }) {
      delete state.runtime[path];
    },
  },
  extraReducers: (builder) => {
    builder
      // --- list ---
      .addCase(loadProjects.pending, (state, action) => {
        state.listStatus = 'loading';
        state.listError = null;
        state.directory = action.meta.arg;
      })
      .addCase(loadProjects.fulfilled, (state, { payload }) => {
        state.listStatus = 'succeeded';
        state.items = payload.items;
      })
      .addCase(loadProjects.rejected, (state, action) => {
        state.listStatus = 'failed';
        state.items = [];
        state.listError = action.error.message;
      })
      // --- create ---
      .addCase(createProject.pending, (state) => {
        state.createStatus = 'creating';
        state.createError = null;
        state.createProgress = 'Preparing…';
      })
      .addCase(createProject.fulfilled, (state) => {
        state.createStatus = 'succeeded';
        state.createProgress = null;
      })
      .addCase(createProject.rejected, (state, action) => {
        state.createStatus = 'failed';
        state.createProgress = null;
        state.createError = action.error.message;
      })
      // --- run ---
      .addCase(runProject.pending, (state, action) => {
        state.runtime[action.meta.arg] = { status: 'starting', url: null, error: null };
      })
      .addCase(runProject.rejected, (state, action) => {
        state.runtime[action.meta.arg] = {
          status: 'error',
          url: null,
          error: action.error.message,
        };
      });
  },
});

export const {
  projectStatusChanged,
  createProgressChanged,
  dismissCreateError,
  dismissRuntimeError,
} = projectsSlice.actions;

export default projectsSlice.reducer;
