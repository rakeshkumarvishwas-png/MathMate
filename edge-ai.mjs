// MathMate v24 Offline On-Device AI Engine (Google AI Edge LiteRT-LM Web API)
const LITERT_CDN = 'https://cdn.jsdelivr.net/npm/@litert-lm/core/+esm';

const edgeState = {
  lib: null,
  engine: null,
  conversation: null,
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
    const conversation = await engine.createConversation({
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
    });
    edgeState.engine = engine;
    edgeState.conversation = conversation;
    edgeState.modelLabel = label;
    return getEdgeStatus();
  } finally {
    edgeState.loading = false;
  }
}

export async function solveWithEdgeStream(prompt, onChunk) {
  if (!edgeState.conversation) {
    throw new Error('Offline AI model is not loaded yet.');
  }
  if (edgeState.generating) {
    return '';
  }
  edgeState.generating = true;
  let fullText = '';
  try {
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
