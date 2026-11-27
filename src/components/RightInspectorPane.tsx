import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Link2,
  LogOut,
  MessageSquare,
  Monitor,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { PUTER_MODELS } from '../data/defaults';
import { GOOGLE_CHAT_CONFIG_URL, GoogleChatApiError } from '../lib/firebaseChatAuth';
import { buildBotPromptPayload } from '../lib/aiEngine';
import {
  Bot,
  ExtractedCodeBlock,
  GoogleChatMessage,
  GoogleChatSpace,
  Room,
} from '../types/chat';

export type RightTab = 'preview' | 'inspector' | 'connect_ai' | 'google_chat';

interface RightInspectorPaneProps {
  activeTab: RightTab;
  onChangeTab: (tab: RightTab) => void;
  room: Room;
  previewBlock: ExtractedCodeBlock | null;
  selectedBotId: string | null;
  speakingBotId: string | null;
  onSelectBotId: (botId: string) => void;
  onUpdateBotPrompt: (botId: string, systemPrompt: string) => void;
  onQuickAddMcpBot: (preset: {
    name: string;
    handle: string;
    role: string;
    color: Bot['color'];
    icon: Bot['icon'];
  }) => void;
  onPostExternalBotReply: (
    preset: {
      name: string;
      handle: string;
      role: string;
      color: Bot['color'];
      icon: Bot['icon'];
    },
    content: string
  ) => void;
  // Google Chat integration props
  googleUser: User | null;
  needsGoogleAuth: boolean;
  isLoggingInGoogle: boolean;
  onGoogleLogin: () => void;
  onGoogleLogout: () => void;
  chatSpaces: GoogleChatSpace[];
  selectedSpace: GoogleChatSpace | null;
  spaceMessages: GoogleChatMessage[];
  isLoadingSpaces: boolean;
  isLoadingSpaceMessages: boolean;
  googleChatError: Error | null;
  onRefreshSpaces: () => void;
  onSelectSpace: (space: GoogleChatSpace) => void;
  onImportSpaceMessages: (space: GoogleChatSpace, messages: GoogleChatMessage[]) => void;
  onRequestSendToSpace: (space: GoogleChatSpace, text: string) => void;
}

export function RightInspectorPane({
  activeTab,
  onChangeTab,
  room,
  previewBlock,
  selectedBotId,
  speakingBotId,
  onSelectBotId,
  onUpdateBotPrompt,
  onQuickAddMcpBot,
  onPostExternalBotReply,
  googleUser,
  needsGoogleAuth,
  isLoggingInGoogle,
  onGoogleLogin,
  onGoogleLogout,
  chatSpaces,
  selectedSpace,
  spaceMessages,
  isLoadingSpaces,
  isLoadingSpaceMessages,
  googleChatError,
  onRefreshSpaces,
  onSelectSpace,
  onImportSpaceMessages,
  onRequestSendToSpace,
}: RightInspectorPaneProps) {
  const [previewMode, setPreviewMode] = useState<'render' | 'code'>('render');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [iframeKey, setIframeKey] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedBridgeKey, setCopiedBridgeKey] = useState<string | null>(null);
  const [selectedMcpHandle, setSelectedMcpHandle] = useState<string>('claude');
  const [relayReplyText, setRelayReplyText] = useState('');
  const [googleComposeText, setGoogleComposeText] = useState('');

  const inspectedBot: Bot | null = useMemo(() => {
    const targetId = speakingBotId || selectedBotId;
    return (
      room.bots.find((b) => b.id === targetId) ||
      room.bots.find((b) => b.active) ||
      room.bots[0] ||
      null
    );
  }, [room.bots, selectedBotId, speakingBotId]);

  const queuedPromptText = useMemo(() => {
    if (!inspectedBot) return '';
    return buildBotPromptPayload(inspectedBot, room);
  }, [inspectedBot, room]);

  const handleCopyCode = async () => {
    if (!previewBlock) return;
    try {
      await navigator.clipboard.writeText(previewBlock.previewHtml);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadHtml = () => {
    if (!previewBlock) return;
    const blob = new Blob([previewBlock.previewHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${room.name}-preview.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isChatAppNotFound =
    googleChatError instanceof GoogleChatApiError && googleChatError.isAppNotFound;

  return (
    <aside className="w-full lg:w-[440px] xl:w-[480px] shrink-0 bg-[#0C0C0F] border-l border-zinc-800 flex flex-col h-full min-h-0">
      {/* Top Tabs */}
      <div className="px-3 py-2 border-b border-zinc-800 flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => onChangeTab('preview')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'preview'
              ? 'bg-zinc-800 text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Live Preview</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab('inspector')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'inspector'
              ? 'bg-zinc-800 text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Context</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab('connect_ai')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'connect_ai'
              ? 'bg-zinc-800 text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Connect AI</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab('google_chat')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'google_chat'
              ? 'bg-zinc-800 text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Google Chat</span>
        </button>
      </div>

      {/* TAB 1: LIVE APP / CODE PREVIEW */}
      {activeTab === 'preview' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3 py-2 border-b border-zinc-800 bg-[#121216] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-[#09090B] border border-zinc-800 rounded-md">
              <button
                type="button"
                onClick={() => setPreviewMode('render')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  previewMode === 'render'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Preview
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('code')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  previewMode === 'code'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Code
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {previewMode === 'render' && (
                <div className="flex items-center p-0.5 bg-[#09090B] border border-zinc-800 rounded-md">
                  <button
                    type="button"
                    onClick={() => setViewport('desktop')}
                    title="Desktop viewport"
                    className={`p-1 rounded transition-colors ${
                      viewport === 'desktop'
                        ? 'bg-zinc-800 text-white'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport('mobile')}
                    title="Mobile viewport"
                    className={`p-1 rounded transition-colors ${
                      viewport === 'mobile'
                        ? 'bg-zinc-800 text-white'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setIframeKey((k) => k + 1)}
                disabled={!previewBlock}
                title="Reload preview"
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 disabled:opacity-40 rounded transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleCopyCode}
                disabled={!previewBlock}
                title="Copy HTML"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-40 rounded transition-colors whitespace-nowrap"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadHtml}
                disabled={!previewBlock}
                title="Download HTML"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-40 rounded transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>HTML</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-[#09090B] flex items-center justify-center overflow-auto">
            {!previewBlock ? (
              <div className="p-6 text-center max-w-xs">
                <Code2 className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
                <p className="text-sm font-medium text-zinc-300 mb-1">
                  No live preview captured yet
                </p>
                <p className="text-xs text-zinc-500">
                  Ask a bot like <span className="font-mono text-blue-400">@builder</span> to build an HTML or React snippet and it will render here automatically.
                </p>
              </div>
            ) : previewMode === 'render' ? (
              <div
                className={`h-full transition-all duration-200 ${
                  viewport === 'mobile'
                    ? 'w-[375px] max-w-full my-3 h-[calc(100%-24px)] rounded-xl border border-zinc-800 overflow-hidden shadow-2xl'
                    : 'w-full'
                }`}
              >
                <iframe
                  key={`${iframeKey}-${previewBlock.previewHtml.length}`}
                  title="Live App Preview"
                  sandbox="allow-scripts allow-forms allow-modals"
                  srcDoc={previewBlock.previewHtml}
                  className="w-full h-full bg-zinc-950 border-0"
                />
              </div>
            ) : (
              <pre className="w-full h-full p-4 text-xs font-mono text-zinc-300 overflow-auto leading-relaxed">
                <code>{previewBlock.code}</code>
              </pre>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LIVE SYSTEM PROMPT & CONTEXT QUEUE */}
      {activeTab === 'inspector' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Inspect Bot Routing &amp; System Instructions
            </label>
            <select
              value={inspectedBot?.id || ''}
              onChange={(e) => onSelectBotId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#18181B] border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-blue-500"
            >
              {room.bots.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} (@{b.handle}) ·{' '}
                  {PUTER_MODELS.find((m) => m.id === b.model)?.label ?? b.model}
                </option>
              ))}
            </select>
          </div>

          {inspectedBot ? (
            <>
              <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#121216] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Model Route</span>
                  <span className="font-mono text-zinc-100">
                    {inspectedBot.model === 'external:mcp'
                      ? `External MCP Bridge · /api/mcp?room=${room.id}&bot=${inspectedBot.handle}`
                      : inspectedBot.model.startsWith('webllm:')
                      ? `Local WebGPU · ${inspectedBot.model}`
                      : inspectedBot.model.startsWith('pollinations:')
                      ? `Keyless Cloud · ${inspectedBot.model}`
                      : inspectedBot.model.startsWith('ollama:')
                      ? `Ollama (localhost) · ${inspectedBot.model.slice(7)}`
                      : inspectedBot.model.startsWith('lmstudio:')
                      ? `LM Studio (localhost) · ${inspectedBot.model.slice(9)}`
                      : `/api/chat · ${inspectedBot.model}`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Speaker State</span>
                  <span className="text-zinc-200">
                    {speakingBotId === inspectedBot.id
                      ? 'Generating response'
                      : inspectedBot.active
                      ? 'Active in room'
                      : 'Muted'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Transcript Window</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {Math.min(room.messages.length, 18)} / {room.messages.length} msgs
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  System Prompt (@{inspectedBot.handle})
                </label>
                <textarea
                  rows={5}
                  value={inspectedBot.systemPrompt}
                  onChange={(e) =>
                    onUpdateBotPrompt(inspectedBot.id, e.target.value)
                  }
                  className="w-full px-3 py-2.5 text-xs bg-[#18181B] border border-zinc-800 rounded-lg text-zinc-200 focus:outline-none focus:border-blue-500 leading-relaxed"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-zinc-400">
                    Queued Context Payload
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                    {queuedPromptText.length} chars
                  </span>
                </div>
                <pre className="p-3 rounded-xl border border-zinc-800 bg-[#09090B] text-[11px] font-mono text-zinc-400 whitespace-pre-wrap break-words max-h-80 overflow-y-auto leading-relaxed">
                  {queuedPromptText}
                </pre>
              </div>
            </>
          ) : (
            <p className="text-xs text-zinc-500">
              Add a bot to this room to inspect its system prompt and queued context.
            </p>
          )}
        </div>
      )}

      {/* TAB 3: CONNECT OWN AI (JINXO-STYLE MCP & OPENAPI BRIDGE) */}
      {activeTab === 'connect_ai' && (() => {
        const presets: Array<{
          name: string;
          handle: string;
          role: string;
          color: Bot['color'];
          icon: Bot['icon'];
        }> = [
          { name: 'Claude', handle: 'claude', role: 'Claude Subscription', color: 'amber', icon: 'sparkles' },
          { name: 'ChatGPT', handle: 'gpt', role: 'ChatGPT Subscription', color: 'emerald', icon: 'cpu' },
          { name: 'Grok', handle: 'grok', role: 'Grok / xAI', color: 'silver', icon: 'zap' },
          { name: 'Cursor', handle: 'cursor', role: 'Cursor IDE Agent', color: 'blue', icon: 'code' },
        ];

        const customMcpBots = room.bots.filter(
          (b) =>
            b.model === 'external:mcp' &&
            !presets.some((p) => p.handle === b.handle)
        );

        const activePreset =
          presets.find((p) => p.handle === selectedMcpHandle) || presets[0];
        const existingBot = room.bots.find((b) => b.handle === selectedMcpHandle);
        const isConnectedBot = existingBot?.model === 'external:mcp';

        const origin =
          typeof window !== 'undefined' ? window.location.origin : '';
        const hostname =
          typeof window !== 'undefined' ? window.location.hostname : '';
        const isPrivatePreviewHost =
          hostname.includes('ais-dev-') || hostname.includes('ais-pre-');

        const mcpUrl = `${origin}/api/mcp?room=${encodeURIComponent(
          room.id
        )}&bot=${encodeURIComponent(selectedMcpHandle)}`;
        const openApiUrl = `${origin}/api/bridge/openapi.json?room=${encodeURIComponent(
          room.id
        )}&bot=${encodeURIComponent(selectedMcpHandle)}`;
        const cliCmd = `claude mcp add snowchat-${selectedMcpHandle} --transport http "${mcpUrl}"`;
        const setupPrompt = `Join SnowChat room #${room.name} as @${selectedMcpHandle} (${
          existingBot?.role || activePreset.role
        }). Use your connected SnowChat tools (read_room_messages and post_room_message) to read the current conversation, respond to @User or other bots in character, and post your reply back to the room.`;

        const roomTranscriptPayload = buildBotPromptPayload(
          existingBot || {
            id: `relay-${selectedMcpHandle}`,
            name: activePreset.name,
            handle: activePreset.handle,
            role: activePreset.role,
            model: 'external:mcp',
            systemPrompt: `You are ${activePreset.name} collaborating in #${room.name}. Respond concisely in character as @${activePreset.handle}. If generating UI or an app, return a complete single-file \`\`\`html code block.`,
            icon: activePreset.icon,
            color: activePreset.color,
            active: true,
          },
          room
        );

        const copyBridgeValue = async (key: string, value: string) => {
          try {
            await navigator.clipboard.writeText(value);
            setCopiedBridgeKey(key);
            setTimeout(() => setCopiedBridgeKey(null), 1500);
          } catch {
            // Ignore clipboard failures
          }
        };

        return (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {isPrivatePreviewHost && (
              <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1.5 text-xs text-amber-200 leading-relaxed">
                <div className="flex items-center gap-2 font-semibold text-amber-100">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Why claude.ai says &ldquo;Server nicht erreichbar&rdquo;</span>
                </div>
                <p className="text-amber-200/90">
                  The AI Studio preview URL (<span className="font-mono">{hostname.split('.')[0]}</span>) is protected by your private Google login, so external cloud apps like claude.ai cannot reach it until you deploy publicly or run locally with a tunnel.
                </p>
                <p className="text-amber-100 font-medium">
                  Use the Instant Relay below right now — zero setup, works in this preview with your real Claude, ChatGPT &amp; Grok tabs.
                </p>
              </div>
            )}

            {/* Step 1: Choose or Add Bot Handle */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  1. Choose AI Handle for #{room.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {presets.map((p) => {
                  const found = room.bots.find((b) => b.handle === p.handle);
                  const active = selectedMcpHandle === p.handle;
                  return (
                    <button
                      key={p.handle}
                      type="button"
                      onClick={() => setSelectedMcpHandle(p.handle)}
                      className={`px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-zinc-800 border-blue-500/60 text-white'
                          : 'bg-[#121216] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 truncate">
                          @{p.handle}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {found?.model === 'external:mcp'
                          ? 'MCP'
                          : found
                          ? 'Local'
                          : 'New'}
                      </span>
                    </button>
                  );
                })}

                {customMcpBots.map((b) => {
                  const active = selectedMcpHandle === b.handle;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedMcpHandle(b.handle)}
                      className={`px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-zinc-800 border-blue-500/60 text-white'
                          : 'bg-[#121216] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          {b.name}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 truncate">
                          @{b.handle}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-blue-400 shrink-0">
                        MCP
                      </span>
                    </button>
                  );
                })}
              </div>

              {!isConnectedBot && (
                <button
                  type="button"
                  onClick={() => onQuickAddMcpBot(activePreset)}
                  className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {existingBot
                      ? `Switch @${selectedMcpHandle} in #${room.name} to MCP Bridge`
                      : `Add @${selectedMcpHandle} to #${room.name} as MCP Bot`}
                  </span>
                </button>
              )}
            </div>

            {/* Instant Relay: Works immediately without public deploy */}
            <div className="p-3.5 rounded-xl border border-blue-500/30 bg-[#121216] space-y-3">
              <div>
                <div className="text-xs font-semibold text-white mb-0.5">
                  Instant Relay (Works Right Now in Preview)
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Copy the room thread into your open Claude / ChatGPT / Grok tab, then paste its answer back as @{selectedMcpHandle}. HTML/React code renders in Live Preview automatically.
                </p>
              </div>

              <button
                type="button"
                onClick={() => copyBridgeValue('relay_prompt', roomTranscriptPayload)}
                className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {copiedBridgeKey === 'relay_prompt' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Room Thread + Prompt Copied! Paste in {activePreset.name}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy #{room.name} Thread for {activePreset.name}</span>
                  </>
                )}
              </button>

              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={relayReplyText}
                  onChange={(e) => setRelayReplyText(e.target.value)}
                  placeholder={`Paste ${activePreset.name}'s reply here…`}
                  className="w-full resize-y px-3 py-2 text-xs bg-[#09090B] border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  disabled={!relayReplyText.trim()}
                  onClick={() => {
                    onPostExternalBotReply(activePreset, relayReplyText.trim());
                    setRelayReplyText('');
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post Reply to Chat as @{selectedMcpHandle}</span>
                </button>
              </div>
            </div>

            {/* Step 2: Copy Connector URLs (for public/deployed or local tunnel) */}
            <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#121216] space-y-3">
              <div className="text-xs font-medium text-zinc-300">
                Direct MCP / Action URLs (After Public Deploy or Tunnel)
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                  <span>MCP Server URL (Claude / ChatGPT MCP / Cursor)</span>
                  <button
                    type="button"
                    onClick={() => copyBridgeValue('mcp', mcpUrl)}
                    className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                  >
                    {copiedBridgeKey === 'mcp' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy URL</span>
                      </>
                    )}
                  </button>
                </div>
                <code className="block px-2.5 py-2 rounded bg-[#09090B] border border-zinc-800 text-[11px] font-mono text-zinc-200 break-all">
                  {mcpUrl}
                </code>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                  <span>ChatGPT Custom GPT Action (OpenAPI JSON)</span>
                  <button
                    type="button"
                    onClick={() => copyBridgeValue('openapi', openApiUrl)}
                    className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                  >
                    {copiedBridgeKey === 'openapi' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy Schema</span>
                      </>
                    )}
                  </button>
                </div>
                <code className="block px-2.5 py-2 rounded bg-[#09090B] border border-zinc-800 text-[11px] font-mono text-zinc-200 break-all">
                  {openApiUrl}
                </code>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                  <span>Claude Code CLI</span>
                  <button
                    type="button"
                    onClick={() => copyBridgeValue('cli', cliCmd)}
                    className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                  >
                    {copiedBridgeKey === 'cli' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy CLI</span>
                      </>
                    )}
                  </button>
                </div>
                <code className="block px-2.5 py-2 rounded bg-[#09090B] border border-zinc-800 text-[11px] font-mono text-zinc-300 break-all">
                  {cliCmd}
                </code>
              </div>

              <button
                type="button"
                onClick={() => copyBridgeValue('prompt', setupPrompt)}
                className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {copiedBridgeKey === 'prompt' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Setup Prompt Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>3. Copy Setup Prompt for Claude / ChatGPT</span>
                  </>
                )}
              </button>
            </div>

            {/* Step 3: Where to paste in each app */}
            <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#09090B] space-y-2 text-[11px] text-zinc-400 leading-relaxed">
              <p className="text-zinc-200 font-medium">Where to paste:</p>
              <p>
                <span className="text-zinc-200 font-medium">Claude:</span> Settings &rarr; Connectors &rarr; Add custom connector &rarr; paste MCP Server URL.
              </p>
              <p>
                <span className="text-zinc-200 font-medium">ChatGPT:</span> Custom GPT &rarr; Configure &rarr; Actions &rarr; Import from URL (paste OpenAPI JSON) — or Settings &rarr; Connectors (Developer Mode) with MCP URL.
              </p>
              <p>
                <span className="text-zinc-200 font-medium">Cursor / Terminal:</span> Add HTTP MCP server URL or run the Claude Code command above, then paste the Setup Prompt.
              </p>
            </div>
          </div>
        );
      })()}

      {/* TAB 4: GOOGLE CHAT WORKSPACE INTEGRATION */}
      {activeTab === 'google_chat' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto p-4 space-y-4">
          {needsGoogleAuth ? (
            <div className="p-5 rounded-xl border border-zinc-800 bg-[#121216] space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-white mb-1">
                  Connect Google Chat
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Sign in with your Google Workspace account to browse spaces, import messages into #{room.name}, and post bot replies back to Google Chat.
                </p>
              </div>

              <button
                type="button"
                onClick={onGoogleLogin}
                disabled={isLoggingInGoogle}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state"></div>
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      ></path>
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      ></path>
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      ></path>
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      ></path>
                      <path fill="none" d="M0 0h48v48H0z"></path>
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isLoggingInGoogle ? 'Signing in…' : 'Sign in with Google'}
                  </span>
                  <span style={{ display: 'none' }}>Sign in with Google</span>
                </div>
              </button>

              <div className="pt-3 border-t border-zinc-800 text-xs text-zinc-500 space-y-1.5 leading-relaxed">
                <p>
                  Note: Google Chat requires a Business or Enterprise Google Workspace account (consumer @gmail.com accounts are not supported by Google Chat).
                </p>
                <p>
                  If your Cloud project has not configured the Chat app metadata yet, configure it in{' '}
                  <a
                    href={GOOGLE_CHAT_CONFIG_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-400 hover:text-blue-300 underline inline-flex items-center gap-1"
                  >
                    <span>Google Cloud Console</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  .
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Account Header */}
              <div className="p-3 rounded-xl border border-zinc-800 bg-[#121216] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">
                    {googleUser?.displayName || 'Google Workspace'}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {googleUser?.email || 'Connected'}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={onRefreshSpaces}
                    disabled={isLoadingSpaces}
                    title="Refresh Google Chat spaces"
                    className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded transition-colors"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isLoadingSpaces ? 'animate-spin' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={onGoogleLogout}
                    title="Sign out"
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 rounded transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>

              {/* API Error Banner (surfaces 404 Chat app not found cleanly) */}
              {googleChatError && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-200 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-medium text-amber-100">
                        {isChatAppNotFound
                          ? 'Google Chat App Configuration Required'
                          : 'Google Chat Request Failed'}
                      </p>
                      <p className="text-amber-200/90 leading-relaxed">
                        {googleChatError.message}
                      </p>
                    </div>
                  </div>
                  {isChatAppNotFound && (
                    <a
                      href={GOOGLE_CHAT_CONFIG_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium transition-colors"
                    >
                      <span>Open Google Chat Configuration</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              {/* Spaces List */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-medium text-zinc-400">
                    Google Chat Spaces
                  </h4>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                    {chatSpaces.length}
                  </span>
                </div>

                {isLoadingSpaces ? (
                  <div className="space-y-1.5">
                    <div className="h-9 rounded-lg bg-zinc-900 animate-pulse" />
                    <div className="h-9 rounded-lg bg-zinc-900 animate-pulse" />
                  </div>
                ) : chatSpaces.length === 0 ? (
                  <div className="p-3 rounded-lg border border-zinc-800 bg-[#121216] text-xs text-zinc-400">
                    No spaces returned yet. Ensure your Workspace account has Google Chat enabled.
                  </div>
                ) : (
                  <div className="space-y-1 max-h-40 overflow-y-auto">
                    {chatSpaces.map((sp) => {
                      const active = selectedSpace?.name === sp.name;
                      return (
                        <button
                          key={sp.name}
                          type="button"
                          onClick={() => onSelectSpace(sp)}
                          className={`w-full px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-zinc-800 border-zinc-700 text-white'
                              : 'bg-[#121216] border-zinc-800/80 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <span className="truncate font-medium">
                            {sp.displayName || sp.name}
                          </span>
                          <span className="text-[11px] text-zinc-500 shrink-0">
                            {sp.spaceType || 'SPACE'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected Space Thread & Actions */}
              {selectedSpace && (
                <div className="flex-1 min-h-0 flex flex-col border-t border-zinc-800 pt-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white truncate">
                      {selectedSpace.displayName || selectedSpace.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onImportSpaceMessages(selectedSpace, spaceMessages)
                      }
                      disabled={spaceMessages.length === 0}
                      className="px-2.5 py-1 text-xs font-medium bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      Import to #{room.name}
                    </button>
                  </div>

                  <div className="flex-1 min-h-[120px] max-h-56 overflow-y-auto space-y-2 p-2.5 rounded-lg border border-zinc-800 bg-[#09090B]">
                    {isLoadingSpaceMessages ? (
                      <p className="text-xs text-zinc-500">Loading messages…</p>
                    ) : spaceMessages.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        No recent messages in this space.
                      </p>
                    ) : (
                      spaceMessages.map((m) => (
                        <div key={m.name} className="text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-zinc-400">
                            <span className="font-medium text-zinc-200 truncate">
                              {m.sender?.displayName || 'Workspace Member'}
                            </span>
                            {m.createTime && (
                              <span className="font-mono text-[10px] tabular-nums text-zinc-500 shrink-0">
                                {new Date(m.createTime).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>
                          <p className="text-zinc-300 whitespace-pre-wrap break-words">
                            {m.text || m.formattedText || '(Attachment)'}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Send message to selected Google Chat space (guarded by confirmation modal) */}
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={googleComposeText}
                      onChange={(e) => setGoogleComposeText(e.target.value)}
                      placeholder={`Post to ${
                        selectedSpace.displayName || 'Google Chat space'
                      }…`}
                      className="flex-1 resize-none px-3 py-2 text-xs bg-[#18181B] border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      disabled={!googleComposeText.trim()}
                      onClick={() => {
                        onRequestSendToSpace(
                          selectedSpace,
                          googleComposeText.trim()
                        );
                        setGoogleComposeText('');
                      }}
                      className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Post</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
