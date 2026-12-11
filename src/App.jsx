import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import DirectoryBar from './components/DirectoryBar';
import CreateProjectForm from './components/CreateProjectForm';
import ProjectList from './components/ProjectList';
import {
  createProgressChanged,
  projectStatusChanged,
  restoreLastDirectory,
} from './slices/projectsSlice';

export default function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(restoreLastDirectory());

    // Live events pushed from the main process → Redux
    const offStatus = window.api.onProjectStatus((payload) =>
      dispatch(projectStatusChanged(payload))
    );
    const offProgress = window.api.onCreateProgress((message) =>
      dispatch(createProgressChanged(message))
    );
    return () => {
      offStatus();
      offProgress();
    };
  }, [dispatch]);

  return (
    <div className="app">
      <header className="app__header">
        <h1>⚛️ React Project Manager</h1>
        <p>Create, list and run your local Vite + React projects.</p>
      </header>
      <DirectoryBar />
      <CreateProjectForm />
      <ProjectList />
    </div>
  );
}
