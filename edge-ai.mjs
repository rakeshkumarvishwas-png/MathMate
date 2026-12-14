// MathMate v27 Offline On-Device AI Engine (Google AI Edge LiteRT-LM Web API)
const LITERT_CDN = 'https://cdn.jsdelivr.net/npm/@litert-lm/core/+esm';

const edgeState = {
  lib: null,
  engine: null,
  conversation: null,
  convConfig: null,
  loading: false,
  generating: false,
  modelLabel: ''
};

export function hasWebGpu() {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

export function getEdgeStatus() {
  return {
    webgpu: hasWebGpu(),
    loaded: Boolean(edgeState.engine && edgeState.conversation),
    loading: edgeState.loading,
    generating: edgeState.generating,
    modelLabel: edgeState.modelLabel
  };
}

async function ensureLib() {
  if (!edgeState.lib) {
    edgeState.lib = await import(LITERT_CDN);
  }
  return edgeState.lib;
}

export async function loadEdgeModel(source, label = 'Local Model', systemPrompt = '') {
  if (!hasWebGpu()) {
    throw new Error('WebGPU is not supported in this browser. Use latest Chrome/Edge on Android or Desktop.');
  }
  if (edgeState.loading) {
    throw new Error('Model is already loading...');
  }
  edgeState.loading = true;
  try {
    await unloadEdgeModel();
    const { Engine, SamplerType } = await ensureLib();
    const engine = await Engine.create({
      model: source,
      mainExecutorSettings: { maxNumTokens: 2048 }
    });
    const sysText = systemPrompt || (
      'You are MathMate, an offline math tutor. Solve the math problem clearly step-by-step. ' +
      'Do NOT use LaTeX, $, or markdown asterisks. Use plain symbols like √, π, ×, ÷, ², ³. ' +
      'Start the first line with "Answer: ..." followed by numbered steps.'
    );
    const convConfig = {
      preface: {
        messages: [{ role: 'system', content: sysText }]
      },
      sessionConfig: {
        maxOutputTokens: 1024,
        samplerParams: {
          type: SamplerType ? SamplerType.TOP_P : undefined,
          temperature: 0.25,
          p: 0.9,
          k: 30
        }
      }
    };
    const conversation = await engine.createConversation(convConfig);
    edgeState.engine = engine;
    edgeState.convConfig = convConfig;
    edgeState.conversation = conversation;
    edgeState.modelLabel = label;
    return getEdgeStatus();
  } finally {
    edgeState.loading = false;
  }
}

export async function solveWithEdgeStream(prompt, onChunk) {
  if (!edgeState.engine) {
    throw new Error('Offline AI model is not loaded yet.');
  }
  if (edgeState.generating) {
    return '';
  }
  edgeState.generating = true;
  let fullText = '';
  try {
    // Fresh conversation per question prevents 2048-token context window overflow
    if (edgeState.conversation) {
      try { await edgeState.conversation.delete?.(); } catch (e) {}
      edgeState.conversation = null;
    }
    edgeState.conversation = await edgeState.engine.createConversation(edgeState.convConfig);
    const stream = edgeState.conversation.sendMessageStreaming(prompt);
    for await (const chunk of stream) {
      if (chunk && Array.isArray(chunk.content)) {
        for (const item of chunk.content) {
          if (item && item.type === 'text' && item.text) {
            fullText += item.text;
            if (onChunk) onChunk(fullText, item.text);
          }
        }
      }
    }
    return fullText;
  } finally {
    edgeState.generating = false;
  }
}

export function cancelEdgeGeneration() {
  if (edgeState.conversation && edgeState.generating) {
    try { edgeState.conversation.cancel(); } catch (e) {}
    edgeState.generating = false;
  }
}


const OPFS_FILE_NAME = 'mathmate-saved-model.litertlm';
const OPFS_META_KEY = 'mathmate_opfs_model_meta';

export function hasOpfs() {
  return typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.getDirectory === 'function';
}

export function getSavedModelMeta() {
  try {
    const raw = localStorage.getItem(OPFS_META_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export async function saveModelToOpfs(file) {
  if (!hasOpfs() || !file) return false;
  try {
    if (navigator.storage.persist) {
      try { await navigator.storage.persist(); } catch (e) {}
    }
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(OPFS_FILE_NAME, { create: true });
    const writable = await handle.createWritable();
    await file.stream().pipeTo(writable);
    try {
      localStorage.setItem(OPFS_META_KEY, JSON.stringify({
        name: file.name || 'Saved Model',
        size: file.size || 0,
        savedAt: Date.now()
      }));
    } catch (e) {}
    return true;
  } catch (e) {
    return false;
  }
}

export async function getSavedOpfsFile() {
  if (!hasOpfs()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(OPFS_FILE_NAME);
    const file = await handle.getFile();
    return file && file.size > 0 ? file : null;
  } catch (e) {
    return null;
  }
}

export async function clearSavedOpfsModel() {
  try { localStorage.removeItem(OPFS_META_KEY); } catch (e) {}
  if (!hasOpfs()) return;
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(OPFS_FILE_NAME);
  } catch (e) {}
}

export async function unloadEdgeModel() {
  cancelEdgeGeneration();
  if (edgeState.conversation) {
    try { await edgeState.conversation.delete?.(); } catch (e) {}
    edgeState.conversation = null;
  }
  if (edgeState.engine) {
    try { await edgeState.engine.delete(); } catch (e) {}
    edgeState.engine = null;
  }
  edgeState.modelLabel = '';
}
