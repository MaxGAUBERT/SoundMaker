import { useTransport } from "../../Contexts/features/TransportContext";
import { useStorage } from "../../Contexts/system/StorageContext";
import { useChannelStore } from "../../stores/useChannelStore/useChannelStore";

export default function useProjectManager() {

  const transport = useTransport();
  const storage   = useStorage();


  const collect = () => ({
    meta: { version: 1 },

    channels: useChannelStore.getState().getState(),
    transport: transport.getState(),
  });


  const save = () => {

    if (!storage.currentProjectId) return;

    const data = collect();

    storage.saveProject(storage.currentProjectId, data);
  };


  const saveAs = (name) => {

    const data = collect();

    const project = storage.createProject(name, data); // ✅ un seul appel

    if (!project) {
      console.error("createProject failed");
      return;
    }
  };


  const load = (id) => {

    const data = storage.loadProject(id);

    if (!data) return;

    useChannelStore.getState().setState(data.channels);
    transport.setState(data.transport);

    storage.setCurrentProjectId(id);
  };

  const newProject = () => {
    transport.reset();
    useChannelStore.getState().reset();

    storage.setCurrentProjectId(null);
  };


  return { save, saveAs, load, newProject };
}
