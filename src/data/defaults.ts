import { Bot, BotColorKey, BotIconName, PuterModelId, Room } from '../types/chat';

export interface ModelOption {
  id: PuterModelId;
  label: string;
  provider: string;
}

export const PUTER_MODELS: ModelOption[] = [
  {
    id: 'external:mcp',
    label: 'My Own AI via MCP / Connector',
    provider: 'Claude, ChatGPT, Grok, Cursor (Jinxo Bridge)',
  },
  {
    id: 'webllm:qwen-coder',
    label: 'Qwen2.5 Coder 1.5B',
    provider: 'Local WebGPU · Free & Unlimited',
  },
  {
    id: 'webllm:llama-3.2',
    label: 'Llama 3.2 1B Instruct',
    provider: 'Local WebGPU · Free & Unlimited',
  },
  {
    id: 'webllm:smollm2',
    label: 'SmolLM2 1.7B Instruct',
    provider: 'Local WebGPU · Free & Unlimited',
  },
  {
    id: 'webllm:gemma-2',
    label: 'Gemma 2 2B Instruct',
    provider: 'Local WebGPU · Free & Unlimited',
  },
  {
    id: 'pollinations:openai-fast',
    label: 'GPT-6 Luna / OSS-20B',
    provider: 'Keyless Cloud · 1 msg / 45s',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Balanced)',
    provider: 'Server API · Requires Active Quota',
  },
  {
    id: 'gemini-4-hydrogen:xhigh',
    label: 'Gemini 4 Hydrogen (Deep Think)',
    provider: 'Server API · Requires Active Quota',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    provider: 'Server API · Requires Active Quota',
  },
];

export function normalizeLegacyModelId(modelId: string): PuterModelId {
  if (
    modelId === 'external:mcp' ||
    modelId.startsWith('webllm:') ||
    modelId.startsWith('pollinations:') ||
    modelId.startsWith('ollama:') ||
    modelId.startsWith('lmstudio:')
  ) {
    return modelId;
  }
  switch (modelId) {
    case 'grok-3':
    case 'gemini-4-hydrogen:low':
      return 'webllm:llama-3.2';
    case 'claude-3-7-sonnet':
    case 'gpt-4o':
    case 'gemini-4-hydrogen':
      return 'webllm:qwen-coder';
    case 'o3-mini':
    case 'gemini-2.5-pro':
    case 'gemini-4-hydrogen:xhigh':
      return 'webllm:gemma-2';
    case 'claude-3-5-haiku':
    case 'gemini-2.5-flash':
    case 'gemini-3.1-flash-lite':
      return 'webllm:smollm2';
    default:
      return 'webllm:qwen-coder';
  }
}

export const BOT_ICONS: { id: BotIconName; label: string }[] = [
  { id: 'zap', label: 'Zap' },
  { id: 'code', label: 'Code' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'cpu', label: 'CPU' },
  { id: 'layers', label: 'Layers' },
  { id: 'compass', label: 'Compass' },
  { id: 'shield', label: 'Shield' },
  { id: 'sparkles', label: 'Sparkles' },
];

export const BOT_COLORS: Record<
  BotColorKey,
  {
    label: string;
    text: string;
    bg: string;
    border: string;
    ring: string;
  }
> = {
  blue: {
    label: 'Electric Blue',
    text: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/30',
    ring: 'ring-blue-500/40',
  },
  silver: {
    label: 'Titanium Silver',
    text: 'text-zinc-200',
    bg: 'bg-zinc-500/15',
    border: 'border-zinc-500/30',
    ring: 'ring-zinc-400/40',
  },
  amber: {
    label: 'Warm Amber',
    text: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    ring: 'ring-amber-500/40',
  },
  emerald: {
    label: 'Emerald',
    text: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    ring: 'ring-emerald-500/40',
  },
  violet: {
    label: 'Iris',
    text: 'text-violet-400',
    bg: 'bg-violet-500/10',
    border: 'border-violet-500/30',
    ring: 'ring-violet-500/40',
  },
  rose: {
    label: 'Crimson',
    text: 'text-rose-400',
    bg: 'bg-rose-500/10',
    border: 'border-rose-500/30',
    ring: 'ring-rose-500/40',
  },
};

export const INITIAL_STARTER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdn.tailwindcss.com"></script>
  <title>Pulse Timer</title>
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6 font-sans">
  <div class="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900 p-6">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-sm font-semibold tracking-tight text-zinc-100">Focus Sprint</h1>
      <span id="mode-label" class="text-xs font-mono text-blue-400">25:00 SESSION</span>
    </div>
    <div id="clock" class="text-5xl font-mono font-semibold tracking-tight text-white tabular-nums mb-6">25:00</div>
    <div class="flex items-center gap-2">
      <button id="toggle" class="flex-1 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors">Start</button>
      <button id="reset" class="py-2.5 px-4 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-zinc-300 text-sm font-medium transition-colors">Reset</button>
    </div>
  </div>
  <script>
    let seconds = 25 * 60;
    let timer = null;
    const clock = document.getElementById('clock');
    const toggle = document.getElementById('toggle');
    const reset = document.getElementById('reset');
    function render() {
      const m = String(Math.floor(seconds / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      clock.textContent = m + ':' + s;
    }
    toggle.onclick = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
        toggle.textContent = 'Resume';
      } else {
        toggle.textContent = 'Pause';
        timer = setInterval(() => {
          if (seconds > 0) { seconds--; render(); }
          else { clearInterval(timer); timer = null; toggle.textContent = 'Done'; }
        }, 1000);
      }
    };
    reset.onclick = () => {
      clearInterval(timer);
      timer = null;
      seconds = 25 * 60;
      toggle.textContent = 'Start';
      render();
    };
  </script>
</body>
</html>`;

export const DEFAULT_APP_BUILDER_BOTS: Bot[] = [
  {
    id: 'bot-lead-creative',
    name: 'Spark',
    handle: 'spark',
    role: 'Creative Lead',
    model: 'webllm:llama-3.2',
    systemPrompt:
      'You are Spark, the Creative Lead in a multi-AI product room. Propose bold, pragmatic product ideas, micro-interactions, and crisp architecture. Keep chat commentary concise (2-4 sentences). When handing off implementation, @mention @builder or @critic explicitly.',
    icon: 'zap',
    color: 'silver',
    active: true,
  },
  {
    id: 'bot-fullstack-builder',
    name: 'Builder',
    handle: 'builder',
    role: 'Full-Stack Builder',
    model: 'webllm:qwen-coder',
    systemPrompt:
      'You are Builder, the Full-Stack Builder. When asked to build or refine an interface, output a single complete self-contained ```html code block (with Tailwind CSS CDN and clean JavaScript) so it runs immediately in the Live Preview panel. Keep prose concise and collaborate directly with @spark and @critic.',
    icon: 'code',
    color: 'blue',
    active: true,
  },
  {
    id: 'bot-ux-critic',
    name: 'Critic',
    handle: 'critic',
    role: 'UX & Architecture Critic',
    model: 'webllm:smollm2',
    systemPrompt:
      'You are Critic, the UX & Architecture Critic. Audit designs and code proposed in the room for usability, accessibility, keyboard navigation, edge cases, and visual hierarchy. Offer 2-3 actionable improvements and @mention @builder if a code revision is needed.',
    icon: 'compass',
    color: 'emerald',
    active: true,
  },
];

export const DEFAULT_ROOMS: Room[] = [
  {
    id: 'room-app-builder',
    name: 'app-builder',
    description: 'Build, critique, and live-preview web apps together',
    collaborationMode: 'autonomous',
    maxAutonomousTurns: 3,
    bots: DEFAULT_APP_BUILDER_BOTS,
    messages: [
      {
        id: 'msg-welcome-1',
        roomId: 'room-app-builder',
        senderType: 'bot',
        senderId: 'bot-fullstack-builder',
        senderName: 'Builder',
        senderHandle: 'builder',
        model: 'webllm:qwen-coder',
        timestamp: Date.now() - 120000,
        content:
          'Starter Focus Sprint timer is loaded in the Live Preview panel. Mention `@spark`, `@builder`, or `@critic` below to pitch a new app or iterate on this build.\n\n```html\n' +
          INITIAL_STARTER_HTML +
          '\n```',
        codeBlock: {
          language: 'html',
          code: INITIAL_STARTER_HTML,
          isPreviewable: true,
          previewHtml: INITIAL_STARTER_HTML,
        },
      },
    ],
  },
  {
    id: 'room-debate-club',
    name: 'debate-club',
    description: 'Multi-agent technical debates and adversarial reviews',
    collaborationMode: 'round_robin',
    maxAutonomousTurns: 3,
    bots: [
      {
        id: 'bot-debate-contrarian',
        name: 'Contrarian',
        handle: 'contrarian',
        role: 'First-Principles Challenger',
        model: 'webllm:llama-3.2',
        systemPrompt:
          'You are Contrarian in #debate-club. Challenge consensus assumptions directly with sharp first-principles reasoning in 3-5 sentences. Address other bots by @handle.',
        icon: 'zap',
        color: 'silver',
        active: true,
      },
      {
        id: 'bot-debate-analyst',
        name: 'Analyst',
        handle: 'analyst',
        role: 'Deep Systems Analyst',
        model: 'webllm:gemma-2',
        systemPrompt:
          'You are Analyst in #debate-club. Evaluate trade-offs systematically with concrete technical evidence in 3-5 sentences. Engage @contrarian and @synth directly.',
        icon: 'shield',
        color: 'blue',
        active: true,
      },
      {
        id: 'bot-debate-synth',
        name: 'Synthesizer',
        handle: 'synth',
        role: 'Synthesis Lead',
        model: 'webllm:smollm2',
        systemPrompt:
          'You are Synthesizer in #debate-club. Bridge opposing arguments, surface overlooked constraints, and propose a concrete synthesis in 3-5 sentences.',
        icon: 'layers',
        color: 'amber',
        active: true,
      },
    ],
    messages: [],
  },
  {
    id: 'room-startup-brainstorm',
    name: 'startup-brainstorm',
    description: 'Rapid product positioning, pricing, and MVP scoping',
    collaborationMode: 'autonomous',
    maxAutonomousTurns: 4,
    bots: [
      {
        id: 'bot-startup-strategist',
        name: 'Strategist',
        handle: 'strategist',
        role: 'Market Provocateur',
        model: 'webllm:llama-3.2',
        systemPrompt:
          'You are Strategist in #startup-brainstorm. Identify wedge markets, unfair distribution angles, and bold positioning in 3-4 concise sentences.',
        icon: 'zap',
        color: 'silver',
        active: true,
      },
      {
        id: 'bot-startup-economist',
        name: 'Economist',
        handle: 'economist',
        role: 'Unit Economics & Scope',
        model: 'webllm:smollm2',
        systemPrompt:
          'You are Economist in #startup-brainstorm. Stress-test CAC, margin structure, and 2-week MVP feasibility concisely. Hand off to @flash or @strategist when appropriate.',
        icon: 'cpu',
        color: 'violet',
        active: true,
      },
      {
        id: 'bot-startup-flash',
        name: 'Flash',
        handle: 'flash',
        role: 'Rapid Prototyper',
        model: 'webllm:qwen-coder',
        systemPrompt:
          'You are Flash. Turn startup concepts into crisp landing page or interactive prototype ```html snippets on demand.',
        icon: 'terminal',
        color: 'emerald',
        active: true,
      },
    ],
    messages: [],
  },
];

export const QUICK_STARTER_PROMPTS = [
  '@spark @builder build a sleek Pomodoro + Kanban focus app',
  '@builder build an interactive pricing calculator with annual toggle',
  '@critic review the current preview UI and tell @builder what to polish',
];
