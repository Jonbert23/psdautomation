/**
 * Entry of the hidden render window (render.html). The main process sends RenderTasks; this page
 * renders them with the same code the Studio editor uses and sends the encoded files back.
 */
import { runRenderTask } from "./studio/renderFiles";
import type { RenderTask } from "@shared/studio";

interface WorkerBridge {
  onTask: (handler: (task: RenderTask) => Promise<unknown>) => void;
  ready: () => void;
}

const bridge = (window as unknown as { renderWorker?: WorkerBridge }).renderWorker;
if (bridge) {
  bridge.onTask((task) => runRenderTask(task));
  void document.fonts.ready.then(() => bridge.ready());
}
