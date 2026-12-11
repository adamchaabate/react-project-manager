import { useSelector } from 'react-redux';
import ProjectCard from './ProjectCard';

export default function ProjectList() {
  const { directory, items, listStatus, listError } = useSelector((s) => s.projects);

  let body;
  if (!directory) body = <p className="empty">Pick a folder to see your React projects.</p>;
  else if (listStatus === 'loading') body = <p className="empty">⏳ Scanning folder…</p>;
  else if (listStatus === 'failed') body = <div className="error"><pre>{listError}</pre></div>;
  else if (items.length === 0)
    body = <p className="empty">No React + Vite project found in this folder.</p>;
  else
    body = (
      <div className="grid">
        {items.map((project) => (
          <ProjectCard key={project.path} project={project} />
        ))}
      </div>
    );

  return (
    <section>
      <h2>Projects {items.length > 0 && <span className="count">{items.length}</span>}</h2>
      {body}
    </section>
  );
}
