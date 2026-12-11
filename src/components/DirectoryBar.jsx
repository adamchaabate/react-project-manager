import { useDispatch, useSelector } from 'react-redux';
import { chooseDirectory, loadProjects } from '../slices/projectsSlice';

export default function DirectoryBar() {
  const dispatch = useDispatch();
  const { directory, listStatus } = useSelector((s) => s.projects);
  const loading = listStatus === 'loading';

  return (
    <section className="card directory">
      <div className="directory__path">
        <span className="label">Projects folder</span>
        <code>{directory ?? 'No folder selected'}</code>
      </div>
      <div className="actions">
        <button className="btn btn--primary" onClick={() => dispatch(chooseDirectory())}>
          📂 Choose folder
        </button>
        <button
          className="btn"
          disabled={!directory || loading}
          onClick={() => dispatch(loadProjects(directory))}
        >
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
      </div>
    </section>
  );
}
