import { useDispatch, useSelector } from 'react-redux';
import {
  dismissRuntimeError,
  openProjectInBrowser,
  runProject,
  stopProject,
} from '../slices/projectsSlice';

const STATUS_LABEL = {
  idle: 'Stopped',
  installing: 'Installing dependencies…',
  starting: 'Starting dev server…',
  running: 'Running',
  error: 'Error',
};

export default function ProjectCard({ project }) {
  const dispatch = useDispatch();
  const runtime = useSelector((s) => s.projects.runtime[project.path]);
  const status = runtime?.status ?? 'idle';

  const busy = status === 'installing' || status === 'starting';
  const canRun = (status === 'idle' || status === 'error') && project.hasDevScript;

  return (
    <article className={`card project project--${status}`}>
      <div className="project__top">
        <h3>{project.name}</h3>
        <span className={`badge badge--${status}`}>{STATUS_LABEL[status]}</span>
      </div>

      <code className="project__path">{project.path}</code>

      <div className="tags">
        <span className="tag">React</span>
        <span className="tag">Vite</span>
        {project.hasRedux && <span className="tag tag--redux">Redux Toolkit</span>}
        {!project.hasNodeModules && <span className="tag tag--warn">not installed</span>}
      </div>

      {status === 'running' && runtime.url && <p className="project__url">🌐 {runtime.url}</p>}

      {status === 'error' && (
        <div className="error">
          <pre>{runtime.error}</pre>
          <button className="btn btn--small" onClick={() => dispatch(dismissRuntimeError(project.path))}>
            Dismiss
          </button>
        </div>
      )}

      <div className="actions">
        {canRun && (
          <button className="btn btn--primary" onClick={() => dispatch(runProject(project.path))}>
            ▶ Run
          </button>
        )}
        {!project.hasDevScript && <span className="hint">No "dev" script</span>}
        {busy && (
          <button className="btn" onClick={() => dispatch(stopProject(project.path))}>
            Cancel
          </button>
        )}
        {status === 'running' && (
          <>
            <button className="btn" onClick={() => dispatch(openProjectInBrowser(project.path))}>
              🌐 Open
            </button>
            <button className="btn btn--danger" onClick={() => dispatch(stopProject(project.path))}>
              ■ Stop
            </button>
          </>
        )}
      </div>
    </article>
  );
}
