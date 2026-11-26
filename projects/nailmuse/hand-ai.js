(function () {
  const MODULE_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/vision_bundle.mjs';
  const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
  const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  let taskPromise;

  async function createTask() {
    const vision = await import(MODULE_URL);
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
    const options = {
      baseOptions: { modelAssetPath: MODEL_URL },
      runningMode: 'IMAGE',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5
    };
    try {
      const task = await vision.HandLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'GPU' }
      });
      task.nailMuseDelegate = 'GPU';
      return task;
    } catch (gpuError) {
      const task = await vision.HandLandmarker.createFromOptions(fileset, options);
      task.nailMuseDelegate = 'CPU';
      return task;
    }
  }

  window.NailMuseAI = {
    status: 'idle',
    async analyze(image) {
      try {
        this.status = 'loading';
        taskPromise ||= createTask();
        const task = await taskPromise;
        const result = task.detect(image);
        this.status = 'ready';
        this.delegate = task.nailMuseDelegate;
        return result;
      } catch (error) {
        this.status = 'error';
        taskPromise = undefined;
        throw error;
      }
    }
  };
})();
