import { useState } from "react";

export default function NewProjectModal({onClose, onCreate}) {
  const [newProjectName, setNewProjectName] = useState("");

  const handleCreateProject = () => {
    if (newProjectName.trim() === '') return;
    onCreate(newProjectName);
    onClose();
  }

    return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3" >
      <div role="dialog" aria-modal="true" aria-labelledby="project-title" className=" p-6 rounded-xl shadow-xl w-full max-w-md relative border z-50">
        <h2 id="project-title" className="text-lg font-bold mb-4">Create New Project</h2>
        <form onSubmit={event => { event.preventDefault(); handleCreateProject(); }} className="space-y-4">
          <input
            type="text"
            autoFocus aria-label="Project Name" placeholder="Project Name"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            className="w-full px-4 py-2 border rounded"
          />
          <button
            type="submit"
            disabled={!newProjectName.trim()}
            className="px-4 py-2 rounded hover:bg-gray-400"
          >
            Create
          </button>
        </form>
        <button
          aria-label="Close" onClick={onClose}
          className="absolute top-2 right-2 hover:text-black"
        >
          ✕
        </button>
      </div>
    </div>
    )
}