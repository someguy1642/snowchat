import {
  CreateMLCEngine,
  MLCEngineInterface,
  prebuiltAppConfig,
} from '@mlc-ai/web-llm';
import { Bot, ChatMessage, ExtractedCodeBlock, Room } from '../types/chat';

let cachedEngine: MLCEngineInterface | null = null;
let cachedEngineModelId: string | null = null;

function hasWebGPU(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

function resolveWebLlmModelId(presetId: string): string {
  const list = prebuiltAppConfig.model_list;
  const pick = (patterns: string[]): string | null => {
    for (const pat of patterns) {
      const lower = pat.toLowerCase();
      const found =
        list.find(
          (m) =>
            m.model_id.toLowerCase().includes(lower) &&
            m.model_id.toLowerCase().includes('q4f16_1')
        ) || list.find((m) => m.model_id.toLowerCase().includes(lower));
      if (found) return found.model_id;
    }
    return null;
  };

  switch (presetId) {
    case 'webllm:qwen-coder':
      return (
        pick(['Qwen2.5-Coder-1.5B-Instruct', 'Qwen2.5-1.5B-Instruct']) ??
        list[0].model_id
      );
    case 'webllm:llama-3.2':
      return (
        pick(['Llama-3.2-1B-Instruct', 'Llama-3.2-3B-Instruct']) ??
        list[0].model_id
      );
    case 'webllm:smollm2':
      return (
        pick(['SmolLM2-1.7B-Instruct', 'SmolLM2-360M-Instruct']) ??
        list[0].model_id
      );
    case 'webllm:gemma-2':
      return (
        pick(['gemma-2-2b-it', 'Qwen2.5-1.5B-Instruct']) ?? list[0].model_id
      );
    default:
      return list[0].model_id;
  }
}

async function callWebLlm(
  presetId: string,
  systemInstruction: string,
  prompt: string,
  onProgress?: (status: string) => void
): Promise<string> {
  if (!hasWebGPU()) {
    onProgress?.('WebGPU unavailable — falling back to keyless cloud…');
    return callPollinations(systemInstruction, prompt);
  }

  const targetModelId = resolveWebLlmModelId(presetId);

  if (!cachedEngine || cachedEngineModelId !== targetModelId) {
    if (cachedEngine) {
      try {
        await cachedEngine.unload();
      } catch {
        // Ignore unload errors
      }
      cachedEngine = null;
      cachedEngineModelId = null;
    }

    onProgress?.(`Preparing ${targetModelId} in browser…`);
    cachedEngine = await CreateMLCEngine(targetModelId, {
      initProgressCallback: (report) => {
        if (report.text) {
          onProgress?.(report.text);
        }
      },
    });
    cachedEngineModelId = targetModelId;
  }

  onProgress?.(`Generating with ${targetModelId}…`);
  const completion = await cachedEngine.chat.completions.create({
    messages: [
      { role: 'system', content: systemInstruction },
      { role: 'user', content: prompt },
    ],
    temperature: 0.7,
    max_tokens: 1500,
  });

  const text = (completion.choices?.[0]?.message?.content ?? '').trim();
  if (!text) {
    throw new Error(`Local model ${targetModelId} returned an empty reply.`);
  }
  return text;
}

async function callPollinations(
  systemInstruction: string,
  prompt: string
): Promise<string> {
  const res = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai-fast',
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ],
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Keyless cloud returned HTTP ${res.status}.`
    );
  }

  const text = (data?.choices?.[0]?.message?.content ?? '').trim();
  if (!text) {
    throw new Error('Keyless cloud returned an empty reply.');
  }
  return text;
}

export interface LocalDiscoveredModel {
  id: string;
  label: string;
  provider: string;
}

export async function fetchLocalServerModels(): Promise<LocalDiscoveredModel[]> {
  const discovered: LocalDiscoveredModel[] = [];

  try {
    const res = await fetch('http://localhost:11434/api/tags', {
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const json = (await res.json()) as { models?: Array<{ name: string }> };
      for (const m of json.models ?? []) {
        discovered.push({
          id: `ollama:${m.name}`,
          label: m.name,
          provider: 'Ollama (localhost:11434)',
        });
      }
    }
  } catch {
    // Ollama not running or CORS not enabled
  }

  try {
    const res = await fetch('http://localhost:1234/v1/models', {
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: Array<{ id: string }> };
      for (const m of json.data ?? []) {
        discovered.push({
          id: `lmstudio:${m.id}`,
          label: m.id,
          provider: 'LM Studio (localhost:1234)',
        });
      }
    }
  } catch {
    // LM Studio not running or CORS not enabled
  }

  return discovered;
}

async function callLocalOpenAiServer(
  endpoint: string,
  modelName: string,
  systemInstruction: string,
  prompt: string,
  providerLabel: string
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: prompt },
        ],
      }),
    });
  } catch {
    throw new Error(
      `Could not reach ${providerLabel}. Make sure it is running locally and CORS is enabled (for Ollama: OLLAMA_ORIGINS="*" ollama serve).`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(
      data?.error?.message || `${providerLabel} returned HTTP ${res.status}.`
    );
  }

  const text = (data?.choices?.[0]?.message?.content ?? '').trim();
  if (!text) {
    throw new Error(`${providerLabel} returned an empty response.`);
  }
  return text;
}

export function extractMentions(text: string, bots: Bot[]): Bot[] {
  const matches = Array.from(text.matchAll(/@([a-zA-Z0-9_-]+)/g));
  const seen = new Set<string>();
  const mentioned: Bot[] = [];

  for (const match of matches) {
    const rawHandle = match[1].toLowerCase();
    const matchedBot = bots.find(
      (b) =>
        b.active &&
        (b.handle.toLowerCase() === rawHandle ||
          b.name.toLowerCase().replace(/\s+/g, '') === rawHandle)
    );
    if (matchedBot && !seen.has(matchedBot.id)) {
      seen.add(matchedBot.id);
      mentioned.push(matchedBot);
    }
  }
  return mentioned;
}

export function buildSystemInstructionForBot(bot: Bot, room: Room): string {
  const activeRoster = room.bots
    .filter((b) => b.active)
    .map((b) => `@${b.handle} (${b.name} · ${b.role})`)
    .join('\n');

  const collaborationNote =
    room.collaborationMode === 'autonomous'
      ? `Collaboration mode is AUTONOMOUS HANDOFF. If another participant should respond next (critique, build, or review), explicitly @mention their handle (e.g., @builder or @critic) at the end of your reply. If the discussion or build is complete for the user to inspect, do not force an unnecessary handoff.`
      : room.collaborationMode === 'round_robin'
      ? `Collaboration mode is ROUND ROBIN. Build constructively on the previous speaker's points and keep your reply crisp.`
      : `Collaboration mode is MANUAL. Respond directly to the user's request and prior context.`;

  return [
    `ROLE & IDENTITY: You are @${bot.handle} (${bot.name} — ${bot.role}).`,
    bot.systemPrompt,
    '',
    `ROOM: #${room.name} (${room.description})`,
    `ACTIVE PARTICIPANTS IN ROOM:`,
    activeRoster || '(Only you are active)',
    '',
    collaborationNote,
    `IMPORTANT FORMATTING RULES:`,
    `- Reply in character as @${bot.handle} without prefixing your whole message with "@${bot.handle}:".`,
    `- Keep explanations crisp and collaborative.`,
    `- Whenever you produce a runnable UI, app, or interactive demo, wrap the complete code in a single fenced \`\`\`html (complete HTML with Tailwind CDN & inline JS) or \`\`\`jsx / \`\`\`tsx block so the Live Preview panel renders it immediately.`,
  ].join('\n');
}

export function buildBotPromptPayload(
  bot: Bot,
  room: Room,
  messages: ChatMessage[] = room.messages
): string {
  const recentMessages = messages.slice(-12);
  const formattedTranscript =
    recentMessages.length === 0
      ? '(No prior messages in this room yet.)'
      : recentMessages
          .map((m) => {
            const prefix =
              m.senderType === 'user'
                ? '@User'
                : m.senderType === 'system'
                ? '@GoogleChat'
                : `@${m.senderHandle}`;
            return `${prefix}: ${m.content}`;
          })
          .join('\n\n');

  return [
    `ROOM CONVERSATION TRANSCRIPT:`,
    formattedTranscript,
    '',
    `Respond now as @${bot.handle}:`,
  ].join('\n');
}

export async function syncRoomWithBridge(room: Room): Promise<ChatMessage[]> {
  try {
    const res = await fetch(
      `/api/bridge/rooms/${encodeURIComponent(room.id)}/sync`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: room.name,
          description: room.description,
          bots: room.bots.map((b) => ({
            id: b.id,
            name: b.name,
            handle: b.handle,
            role: b.role,
            model: b.model,
            active: b.active,
          })),
          messages: room.messages.map((m) => ({
            id: m.id,
            roomId: m.roomId,
            senderType: m.senderType,
            senderId: m.senderId,
            senderName: m.senderName,
            senderHandle: m.senderHandle,
            model: m.model,
            content: m.content,
            timestamp: m.timestamp,
          })),
        }),
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      newExternalMessages?: Array<{
        id: string;
        roomId: string;
        senderType: 'bot';
        senderId: string;
        senderName: string;
        senderHandle: string;
        model?: string;
        content: string;
        timestamp: number;
      }>;
    };
    return (data.newExternalMessages ?? []).map((m) => ({
      ...m,
      codeBlock: extractCodeFromContent(m.content),
    }));
  } catch {
    return [];
  }
}

export async function callBotApi(
  bot: Bot,
  room: Room,
  messages: ChatMessage[] = room.messages,
  onProgress?: (status: string) => void
): Promise<string> {
  const systemInstruction = buildSystemInstructionForBot(bot, room);
  const prompt = buildBotPromptPayload(bot, room, messages);

  if (bot.model === 'external:mcp') {
    await syncRoomWithBridge({ ...room, messages });
    return '';
  }

  if (bot.model.startsWith('webllm:')) {
    return callWebLlm(bot.model, systemInstruction, prompt, onProgress);
  }

  if (bot.model.startsWith('pollinations:')) {
    onProgress?.('Querying keyless cloud model…');
    return callPollinations(systemInstruction, prompt);
  }

  if (bot.model.startsWith('ollama:')) {
    const modelName = bot.model.slice('ollama:'.length);
    onProgress?.(`Running ${modelName} on Ollama (localhost)…`);
    return callLocalOpenAiServer(
      'http://localhost:11434/v1/chat/completions',
      modelName,
      systemInstruction,
      prompt,
      'Ollama'
    );
  }

  if (bot.model.startsWith('lmstudio:')) {
    const modelName = bot.model.slice('lmstudio:'.length);
    onProgress?.(`Running ${modelName} on LM Studio (localhost)…`);
    return callLocalOpenAiServer(
      'http://localhost:1234/v1/chat/completions',
      modelName,
      systemInstruction,
      prompt,
      'LM Studio'
    );
  }

  onProgress?.(`Calling server /api/chat (${bot.model})…`);
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      systemInstruction,
      modelId: bot.model,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    text?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || `Server returned HTTP ${res.status}.`);
  }

  const text = (data.text ?? '').trim();
  if (!text) {
    throw new Error(`Model ${bot.model} returned an empty response.`);
  }
  return text;
}

function wrapReactSnippetToHtml(code: string): string {
  const cleaned = code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/export\s+default\s+function\s+([A-Za-z0-9_]+)/g, 'function $1')
    .replace(/export\s+default\s+/g, 'const __DefaultExport = ')
    .replace(/export\s+/g, '');

  const fnMatch =
    cleaned.match(/function\s+([A-Z][A-Za-z0-9_]*)\s*\(/) ||
    cleaned.match(/const\s+([A-Z][A-Za-z0-9_]*)\s*=\s*\(/);
  const componentName = fnMatch ? fnMatch[1] : '__DefaultExport';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script crossorigin src="https://unpkg.com/react@18/umd/react.development.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <title>Live React Preview</title>
</head>
<body class="bg-zinc-950 text-zinc-100 min-h-screen">
  <div id="root"></div>
  <script type="text/babel">
    const { useState, useEffect, useRef, useMemo, useCallback } = React;
    ${cleaned}
    const TargetComponent = typeof ${componentName} !== 'undefined' ? ${componentName} : (() => <div className="p-6 text-sm text-zinc-400">Preview ready — export a React component to render.</div>);
    ReactDOM.createRoot(document.getElementById('root')).render(<TargetComponent />);
  </script>
</body>
</html>`;
}

function wrapFragmentToHtml(code: string, lang: string): string {
  if (lang === 'css') {
    return `<!DOCTYPE html><html><head><style>${code}</style></head><body class="bg-zinc-950 text-zinc-100 p-6"><p>CSS loaded.</p></body></html>`;
  }
  if (lang === 'javascript' || lang === 'js') {
    return `<!DOCTYPE html><html><head><script src="https://cdn.tailwindcss.com"></script></head><body class="bg-zinc-950 text-zinc-100 p-6"><div id="app"></div><script>${code}</script></body></html>`;
  }
  const hasDoctype = /<!doctype\s+html>/i.test(code) || /<html[\s>]/i.test(code);
  if (hasDoctype) return code;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 p-6">
${code}
</body>
</html>`;
}

export function extractCodeFromContent(content: string): ExtractedCodeBlock | null {
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const blocks: { lang: string; code: string }[] = [];
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    blocks.push({
      lang: (match[1] || 'text').toLowerCase(),
      code: match[2].trim(),
    });
  }

  if (blocks.length === 0) return null;

  const priority = ['html', 'htm', 'jsx', 'tsx', 'react', 'svg', 'javascript', 'js'];
  let chosen = blocks[blocks.length - 1];
  for (const p of priority) {
    const found = [...blocks].reverse().find((b) => b.lang === p);
    if (found) {
      chosen = found;
      break;
    }
  }

  const isHtml =
    chosen.lang === 'html' ||
    chosen.lang === 'htm' ||
    chosen.lang === 'svg' ||
    /<!doctype\s+html>/i.test(chosen.code) ||
    /<html[\s>]/i.test(chosen.code);
  const isReact =
    chosen.lang === 'jsx' ||
    chosen.lang === 'tsx' ||
    chosen.lang === 'react' ||
    (/return\s*\(\s*</.test(chosen.code) && /function\s+[A-Z]/.test(chosen.code));
  const isPreviewable =
    isHtml ||
    isReact ||
    chosen.lang === 'js' ||
    chosen.lang === 'javascript';

  const previewHtml = isReact
    ? wrapReactSnippetToHtml(chosen.code)
    : wrapFragmentToHtml(chosen.code, chosen.lang);

  return {
    language: chosen.lang,
    code: chosen.code,
    isPreviewable,
    previewHtml,
  };
}
