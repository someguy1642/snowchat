export type PuterModelId =
  | 'external:mcp'
  | 'webllm:qwen-coder'
  | 'webllm:llama-3.2'
  | 'webllm:smollm2'
  | 'webllm:gemma-2'
  | 'pollinations:openai-fast'
  | 'gemini-4-hydrogen'
  | 'gemini-4-hydrogen:xhigh'
  | 'gemini-4-hydrogen:low'
  | 'gemini-3.1-flash-lite'
  | (string & {});

export type BotIconName =
  | 'zap'
  | 'code'
  | 'sparkles'
  | 'compass'
  | 'cpu'
  | 'layers'
  | 'shield'
  | 'terminal';

export type BotColorKey =
  | 'blue'
  | 'silver'
  | 'amber'
  | 'emerald'
  | 'violet'
  | 'rose';

export type CollaborationMode = 'manual' | 'round_robin' | 'autonomous';

export interface Bot {
  id: string;
  name: string;
  handle: string; // without @, e.g. 'grok', 'claude', 'gpt'
  role: string;
  model: PuterModelId;
  systemPrompt: string;
  icon: BotIconName;
  color: BotColorKey;
  active: boolean;
}

export interface ExtractedCodeBlock {
  language: string;
  code: string;
  isPreviewable: boolean;
  previewHtml: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderType: 'user' | 'bot' | 'system';
  senderId: string; // 'user' or bot.id
  senderName: string;
  senderHandle: string;
  model?: PuterModelId;
  content: string;
  timestamp: number;
  codeBlock?: ExtractedCodeBlock | null;
  error?: string;
}

export interface Room {
  id: string;
  name: string; // e.g., 'app-builder'
  description: string;
  bots: Bot[];
  messages: ChatMessage[];
  collaborationMode: CollaborationMode;
  maxAutonomousTurns: number;
}

export interface GoogleChatSpace {
  name: string; // e.g. spaces/AAAA...
  displayName?: string;
  spaceType?: string;
  singleUserBotDm?: boolean;
  spaceThreadingState?: string;
}

export interface GoogleChatMessage {
  name: string;
  text?: string;
  formattedText?: string;
  createTime?: string;
  sender?: {
    name?: string;
    displayName?: string;
    type?: string;
  };
}
