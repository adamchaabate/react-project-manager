import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { createProject, dismissCreateError } from '../slices/projectsSlice';

// Same rule as in main.js (the main process re-checks it anyway).
const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,49}$/;

export default function CreateProjectForm() {
  const dispatch = useDispatch();
  const { directory, createStatus, createError, createProgress } = useSelector((s) => s.projects);
  const [name, setName] = useState('');

  const creating = createStatus === 'creating';
  const valid = NAME_PATTERN.test(name);

  const onSubmit = async (event) => {
    event.preventDefault();
    if (!valid || !directory || creating) return;
    const result = await dispatch(createProject(name));
    if (createProject.fulfilled.match(result)) setName('');
  };

  return (
    <section className="card">
      <h2>New project</h2>
      <form className="create" onSubmit={onSubmit}>
        <input
          type="text"
          placeholder="my-awesome-app"
          value={name}
          disabled={!directory || creating}
          onChange={(e) => setName(e.target.value.toLowerCase())}
        />
        <button className="btn btn--primary" type="submit" disabled={!valid || !directory || creating}>
          {creating ? 'Creating…' : '✨ Create (Vite + Redux Toolkit)'}
        </button>
      </form>

      {!directory && <p className="hint">Choose a projects folder first.</p>}
      {name && !valid && (
        <p className="hint">Use lowercase letters, digits, "-" or "_" (max 50 characters).</p>
      )}
      {creating && <p className="progress">⏳ {createProgress}</p>}
      {createError && (
        <div className="error">
          <pre>{createError}</pre>
          <button className="btn btn--small" onClick={() => dispatch(dismissCreateError())}>
            Dismiss
          </button>
        </div>
      )}
      {createStatus === 'succeeded' && <p className="success">✅ Project created.</p>}
    </section>
  );
}
