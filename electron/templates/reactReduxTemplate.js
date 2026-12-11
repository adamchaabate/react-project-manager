'use strict';

/* Files written into every NEW project (Vite + React + Redux Toolkit).
 * Returns { 'relative/path': 'file content' }.
 * The generated sources contain no backticks, so they are safe inside template literals.
 * Dependencies are NOT listed here: `npm install` adds them with the latest versions. */

function getTemplateFiles(projectName) {
  return {
    'package.json':
      JSON.stringify(
        {
          name: projectName,
          private: true,
          version: '0.0.0',
          type: 'module',
          scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
        },
        null,
        2
      ) + '\n',

    '.gitignore': 'node_modules\ndist\n.DS_Store\n',

    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${projectName}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,

    'vite.config.js': `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
})
`,

    'src/main.jsx': `import React from 'react'
import ReactDOM from 'react-dom/client'
import { Provider } from 'react-redux'
import { store } from './app/store'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </React.StrictMode>
)
`,

    'src/app/store.js': `import { configureStore } from '@reduxjs/toolkit'
import counterReducer from '../features/counter/counterSlice'

export const store = configureStore({
  reducer: {
    counter: counterReducer,
  },
})
`,

    'src/features/counter/counterSlice.js': `import { createSlice } from '@reduxjs/toolkit'

const counterSlice = createSlice({
  name: 'counter',
  initialState: { value: 0 },
  reducers: {
    increment(state) {
      state.value += 1
    },
    decrement(state) {
      state.value -= 1
    },
    reset(state) {
      state.value = 0
    },
  },
})

export const { increment, decrement, reset } = counterSlice.actions
export default counterSlice.reducer
`,

    'src/App.jsx': `import { useDispatch, useSelector } from 'react-redux'
import { decrement, increment, reset } from './features/counter/counterSlice'
import './App.css'

export default function App() {
  const count = useSelector((state) => state.counter.value)
  const dispatch = useDispatch()

  return (
    <main className="app">
      <h1>${projectName}</h1>
      <p>Vite + React + Redux Toolkit</p>
      <div className="row">
        <button onClick={() => dispatch(decrement())}>-</button>
        <strong>{count}</strong>
        <button onClick={() => dispatch(increment())}>+</button>
      </div>
      <button className="link" onClick={() => dispatch(reset())}>reset</button>
    </main>
  )
}
`,

    'src/App.css': `.app { max-width: 480px; margin: 12vh auto; text-align: center; }
.row { display: flex; gap: 1rem; justify-content: center; align-items: center; margin: 1.5rem 0; }
.row strong { font-size: 2rem; min-width: 3ch; }
button { padding: 0.5rem 1rem; font-size: 1.1rem; cursor: pointer; }
.link { background: none; border: none; text-decoration: underline; font-size: 0.9rem; }
`,

    'src/index.css': `:root { font-family: system-ui, sans-serif; color-scheme: light dark; }
body { margin: 0; }
`,
  };
}

module.exports = { getTemplateFiles };
