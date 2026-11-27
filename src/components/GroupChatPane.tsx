import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AtSign,
  Check,
  Copy,
  Eraser,
  Play,
  Reply,
  RotateCcw,
  Send,
  Share2,
  Square,
  StepForward,
} from 'lucide-react';
import { PUTER_MODELS, QUICK_STARTER_PROMPTS } from '../data/defaults';
import { Bot, ChatMessage, CollaborationMode, ExtractedCodeBlock, Room } from '../types/chat';
import { BotAvatar } from './BotAvatar';

interface GroupChatPaneProps {
  room: Room;
  inputValue: string;
  onInputChange: (val: string) => void;
  isOrchestrating: boolean;
  speakingBotId: string | null;
  speakingStatus: string | null;
  activeTurnCount: number;
  activeCodeMessageId: string | null;
  onSendMessage: (text: string) => void;
  onStopOrchestration: () => void;
  onStepNextTurn: () => void;
  onChangeMode: (mode: CollaborationMode) => void;
  onChangeMaxTurns: (maxTurns: number) => void;
  onLoadCodeInPreview: (messageId: string, block: ExtractedCodeBlock) => void;
  onClearRoom: () => void;
  onRetryBotTurn: (botId: string) => void;
  onRequestSendToGoogleChat: (message: ChatMessage) => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function getModelLabel(modelId?: string): string {
  if (!modelId) return '';
  return PUTER_MODELS.find((m) => m.id === modelId)?.label ?? modelId;
}

function renderMessageBody(
  content: string,
  bots: Bot[],
  onMentionClick: (handle: string) => void
) {
  const segments: Array<{ type: 'text' | 'code'; value: string; lang?: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        value: content.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: 'code',
      lang: match[1] || 'code',
      value: match[2].trim(),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    segments.push({
      type: 'text',
      value: content.slice(lastIndex),
    });
  }

  const botHandles = new Set(bots.map((b) => b.handle.toLowerCase()));

  const renderInlineMentions = (text: string) => {
    const parts = text.split(/(@[a-zA-Z0-9_-]+)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('@')) {
        const handle = part.slice(1).toLowerCase();
        if (botHandles.has(handle) || handle === 'user') {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handle !== 'user' && onMentionClick(handle)}
              className="font-mono text-blue-400 hover:text-blue-300 transition-colors"
            >
              {part}
            </button>
          );
        }
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-3 text-sm text-zinc-200 leading-relaxed">
      {segments.map((seg, i) => {
        if (seg.type === 'code') {
          const lineCount = seg.value.split('\n').length;
          return (
            <div
              key={i}
              className="rounded-lg border border-zinc-800 bg-[#09090B] overflow-hidden"
            >
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#121216] border-b border-zinc-800 text-xs text-zinc-400">
                <span className="font-mono">{seg.lang}</span>
                <span className="font-mono tabular-nums text-zinc-500">
                  {lineCount} lines
                </span>
              </div>
              <pre className="p-3 text-xs font-mono text-zinc-300 overflow-x-auto max-h-60">
                <code>{seg.value}</code>
              </pre>
            </div>
          );
        }

        const trimmed = seg.value.trim();
        if (!trimmed) return null;
        return (
          <p key={i} className="whitespace-pre-wrap break-words">
            {renderInlineMentions(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

export function GroupChatPane({
  room,
  inputValue,
  onInputChange,
  isOrchestrating,
  speakingBotId,
  speakingStatus,
  activeTurnCount,
  activeCodeMessageId,
  onSendMessage,
  onStopOrchestration,
  onStepNextTurn,
  onChangeMode,
  onChangeMaxTurns,
  onLoadCodeInPreview,
  onClearRoom,
  onRetryBotTurn,
  onRequestSendToGoogleChat,
}: GroupChatPaneProps) {
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mentionAnchor, setMentionAnchor] = useState<{
    start: number;
    query: string;
  } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const activeBots = useMemo(
    () => room.bots.filter((b) => b.active),
    [room.bots]
  );

  const filteredMentionBots = useMemo(() => {
    if (!mentionAnchor) return [];
    const q = mentionAnchor.query.toLowerCase();
    return activeBots.filter(
      (b) =>
        b.handle.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q)
    );
  }, [activeBots, mentionAnchor]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.messages.length, speakingBotId]);

  const speakingBot = room.bots.find((b) => b.id === speakingBotId) || null;

  const detectMentionTrigger = (value: string, cursorPos: number) => {
    const beforeCursor = value.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
    if (match) {
      const atOffset = beforeCursor.lastIndexOf('@');
      setMentionAnchor({ start: atOffset, query: match[1] });
      setMentionIndex(0);
    } else {
      setMentionAnchor(null);
    }
  };

  const insertMentionHandle = (handle: string) => {
    const textarea = textareaRef.current;
    if (mentionAnchor && textarea) {
      const cursor = textarea.selectionStart ?? inputValue.length;
      const before = inputValue.slice(0, mentionAnchor.start);
      const after = inputValue.slice(cursor);
      const next = `${before}@${handle} ${after}`;
      onInputChange(next);
      setMentionAnchor(null);
      requestAnimationFrame(() => {
        textarea.focus();
        const pos = before.length + handle.length + 2;
        textarea.setSelectionRange(pos, pos);
      });
    } else {
      const spacer =
        inputValue.length > 0 && !inputValue.endsWith(' ') ? ' ' : '';
      onInputChange(`${inputValue}${spacer}@${handle} `);
      textareaRef.current?.focus();
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    setMentionAnchor(null);
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionAnchor && filteredMentionBots.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % filteredMentionBots.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex(
          (prev) =>
            (prev - 1 + filteredMentionBots.length) % filteredMentionBots.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const target = filteredMentionBots[mentionIndex] ?? filteredMentionBots[0];
        if (target) insertMentionHandle(target.handle);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionAnchor(null);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section className="flex-1 min-w-0 flex flex-col h-full bg-[#09090B]">
      {/* Workspace Toolbar */}
      <div className="px-4 py-2.5 border-b border-zinc-800 bg-[#0C0C0F] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-white truncate">
              #{room.name}
            </h1>
            <span className="text-xs text-zinc-500 hidden sm:inline truncate">
              {room.description}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Collaboration Mode Segmented Control */}
          <div
            role="group"
            aria-label="Collaboration Mode"
            className="flex items-center p-0.5 bg-[#18181B] border border-zinc-800 rounded-lg"
          >
            {(
              [
                { id: 'manual', label: 'Manual' },
                { id: 'round_robin', label: 'Round Robin' },
                { id: 'autonomous', label: 'Autonomous' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeMode(mode.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  room.collaborationMode === mode.id
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {room.collaborationMode === 'autonomous' && (
            <label className="flex items-center gap-1.5 text-xs text-zinc-400 bg-[#18181B] border border-zinc-800 rounded-lg px-2 py-1 whitespace-nowrap shrink-0">
              <span>Max turns</span>
              <select
                value={room.maxAutonomousTurns}
                onChange={(e) => onChangeMaxTurns(Number(e.target.value))}
                className="bg-transparent text-zinc-100 font-mono tabular-nums focus:outline-none"
              >
                {[2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n} className="bg-zinc-900">
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}

          {isOrchestrating ? (
            <button
              type="button"
              onClick={onStopOrchestration}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStepNextTurn}
              disabled={activeBots.length === 0}
              title="Trigger next bot turn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#18181B] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <StepForward className="w-3.5 h-3.5 text-blue-400" />
              <span>Next Turn</span>
            </button>
          )}

          {room.messages.length > 0 && (
            <button
              type="button"
              onClick={onClearRoom}
              disabled={isOrchestrating}
              title="Clear room messages"
              className="p-1.5 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 rounded-lg transition-colors shrink-0"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
        {room.messages.length === 0 ? (
          <div className="max-w-xl mx-auto my-12 p-6 rounded-xl border border-zinc-800 bg-[#121216] text-center">
            <h3 className="text-base font-semibold text-white mb-1.5">
              Start collaborating in #{room.name}
            </h3>
            <p className="text-sm text-zinc-400 mb-5">
              Mention any active bot with <span className="font-mono text-blue-400">@handle</span> or send a prompt to launch a multi-model discussion.
            </p>
            <div className="space-y-2 text-left">
              {QUICK_STARTER_PROMPTS.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-800 bg-[#18181B] hover:border-zinc-700 hover:bg-zinc-800/80 text-xs text-zinc-200 flex items-center justify-between gap-2 transition-colors text-left"
                >
                  <span className="truncate">{prompt}</span>
                  <Play className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          room.messages.map((msg) => {
            const bot =
              msg.senderType === 'bot'
                ? room.bots.find((b) => b.id === msg.senderId)
                : undefined;

            if (msg.senderType === 'system') {
              return (
                <div
                  key={msg.id}
                  className="px-4 py-3 rounded-lg border border-zinc-800 bg-[#121216] text-xs text-zinc-300"
                >
                  <div className="flex items-center justify-between gap-2 text-zinc-400 mb-1">
                    <span className="font-medium text-zinc-200">
                      {msg.senderName}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatTime(msg.timestamp)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                </div>
              );
            }

            const isLoadedInPreview = activeCodeMessageId === msg.id;

            return (
              <article
                key={msg.id}
                className={`group flex items-start gap-3.5 ${
                  msg.senderType === 'user' ? 'bg-[#121216]/70 p-3.5 rounded-xl border border-zinc-800/80' : ''
                }`}
              >
                <BotAvatar
                  isUser={msg.senderType === 'user'}
                  icon={bot?.icon}
                  color={bot?.color}
                  size="md"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1.5">
                    <span className="text-sm font-semibold text-white">
                      {msg.senderName}
                    </span>
                    <span className="text-xs font-mono text-zinc-400">
                      @{msg.senderHandle}
                    </span>
                    {msg.model && (
                      <>
                        <span aria-hidden="true" className="text-zinc-600">
                          ·
                        </span>
                        <span className="text-xs text-zinc-400">
                          {getModelLabel(msg.model)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <time className="text-xs font-mono tabular-nums text-zinc-500">
                      {formatTime(msg.timestamp)}
                    </time>
                  </div>

                  {msg.error ? (
                    <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-200 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <span>{msg.error}</span>
                      </div>
                      {bot && (
                        <button
                          type="button"
                          onClick={() => onRetryBotTurn(bot.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 rounded transition-colors whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    renderMessageBody(msg.content, room.bots, insertMentionHandle)
                  )}

                  {/* Message Action Row */}
                  {!msg.error && (
                    <div className="flex flex-wrap items-center gap-2 mt-2.5">
                      {msg.senderType === 'bot' && (
                        <button
                          type="button"
                          onClick={() => insertMentionHandle(msg.senderHandle)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded transition-colors whitespace-nowrap"
                        >
                          <Reply className="w-3 h-3" />
                          <span>Reply / Ping</span>
                        </button>
                      )}

                      {msg.codeBlock?.isPreviewable && (
                        <button
                          type="button"
                          onClick={() =>
                            msg.codeBlock && onLoadCodeInPreview(msg.id, msg.codeBlock)
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                            isLoadedInPreview
                              ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                          }`}
                        >
                          <Play className="w-3 h-3" />
                          <span>
                            {isLoadedInPreview ? 'Loaded in Preview' : 'Load in Preview'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onRequestSendToGoogleChat(msg)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded transition-colors whitespace-nowrap"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Send to Google Chat</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msg)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded transition-colors whitespace-nowrap"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}

        {/* Active Speaker Loading Indicator */}
        {speakingBot && (
          <div className="flex items-center gap-3.5 p-3.5 rounded-xl border border-zinc-800 bg-[#121216]">
            <BotAvatar
              icon={speakingBot.icon}
              color={speakingBot.color}
              size="md"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-white">
                  {speakingBot.name}
                </span>
                <span className="font-mono text-zinc-400">
                  @{speakingBot.handle}
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-blue-400">
                  {speakingStatus || `Thinking via ${getModelLabel(speakingBot.model)}`}
                </span>
                {room.collaborationMode === 'autonomous' && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500">
                      Turn {activeTurnCount}/{room.maxAutonomousTurns}
                    </span>
                  </>
                )}
              </div>
              <div className="mt-2 h-1.5 w-48 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full w-1/2 bg-blue-500 rounded-full animate-pulse" />
              </div>
            </div>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* Chat Composer + @mention Popup */}
      <div className="p-4 border-t border-zinc-800 bg-[#0C0C0F] relative">
        {mentionAnchor && filteredMentionBots.length > 0 && (
          <div className="absolute bottom-full left-4 right-4 sm:right-auto sm:w-80 mb-2 rounded-xl border border-zinc-800 bg-[#18181B] shadow-2xl overflow-hidden z-20">
            <div className="px-3 py-1.5 border-b border-zinc-800 text-[11px] font-medium text-zinc-400">
              Mention a bot
            </div>
            <div className="max-h-52 overflow-y-auto py-1">
              {filteredMentionBots.map((bot, idx) => (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => insertMentionHandle(bot.handle)}
                  className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors ${
                    idx === mentionIndex
                      ? 'bg-blue-600/20 text-white'
                      : 'text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <BotAvatar icon={bot.icon} color={bot.color} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-medium text-white truncate">
                        {bot.name}
                      </span>
                      <span className="font-mono text-blue-400">
                        @{bot.handle}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {getModelLabel(bot.model)} · {bot.role}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick @mention bar */}
        {activeBots.length > 0 && (
          <div className="flex items-center gap-1.5 mb-2 overflow-x-auto pb-0.5">
            <span className="text-[11px] text-zinc-500 flex items-center gap-1 shrink-0 mr-1">
              <AtSign className="w-3 h-3" />
              <span>Ping:</span>
            </span>
            {activeBots.map((bot) => (
              <button
                key={bot.id}
                type="button"
                onClick={() => insertMentionHandle(bot.handle)}
                className="px-2 py-0.5 text-xs font-mono text-zinc-300 hover:text-white bg-[#18181B] hover:bg-zinc-800 border border-zinc-800 rounded transition-colors whitespace-nowrap shrink-0"
              >
                @{bot.handle}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={inputValue}
            onChange={(e) => {
              onInputChange(e.target.value);
              detectMentionTrigger(
                e.target.value,
                e.target.selectionStart ?? e.target.value.length
              );
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              activeBots.length > 0
                ? `Message #${room.name}… Type @ to mention (${activeBots
                    .map((b) => `@${b.handle}`)
                    .join(', ')})`
                : 'Add an active bot in the left sidebar to start chatting…'
            }
            className="flex-1 resize-none px-3.5 py-2.5 text-sm bg-[#18181B] border border-zinc-800 rounded-xl text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500 leading-relaxed"
          />

          <button
            type="submit"
            disabled={!inputValue.trim() || isOrchestrating}
            className="h-10 px-4 inline-flex items-center gap-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </section>
  );
}
