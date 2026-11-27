import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, Trash2, X } from 'lucide-react';
import { BOT_COLORS, BOT_ICONS, PUTER_MODELS } from '../data/defaults';
import { fetchLocalServerModels, LocalDiscoveredModel } from '../lib/aiEngine';
import { Bot, BotColorKey, BotIconName, PuterModelId } from '../types/chat';
import { BotAvatar } from './BotAvatar';

interface BotModalProps {
  isOpen: boolean;
  editingBot: Bot | null;
  activeRoomId: string;
  activeRoomName: string;
  onClose: () => void;
  onSave: (botData: Omit<Bot, 'id'>, existingId?: string) => void;
  onDelete?: (botId: string) => void;
}

export function BotModal({
  isOpen,
  editingBot,
  activeRoomId,
  activeRoomName,
  onClose,
  onSave,
  onDelete,
}: BotModalProps) {
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [role, setRole] = useState('');
  const [model, setModel] = useState<PuterModelId>('webllm:qwen-coder');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [icon, setIcon] = useState<BotIconName>('code');
  const [color, setColor] = useState<BotColorKey>('blue');
  const [localModels, setLocalModels] = useState<LocalDiscoveredModel[]>([]);
  const [copiedBridgeKey, setCopiedBridgeKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void fetchLocalServerModels().then((found) => {
      if (!cancelled) setLocalModels(found);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (editingBot) {
      setName(editingBot.name);
      setHandle(editingBot.handle);
      setRole(editingBot.role);
      setModel(editingBot.model);
      setSystemPrompt(editingBot.systemPrompt);
      setIcon(editingBot.icon);
      setColor(editingBot.color);
    } else {
      setName('');
      setHandle('');
      setRole('Specialist');
      setModel('webllm:qwen-coder');
      setSystemPrompt(
        'You are a senior software engineer collaborating in this room. Keep chat replies concise and output complete single-file HTML/Tailwind code when building UI.'
      );
      setIcon('code');
      setColor('blue');
    }
  }, [editingBot, isOpen]);

  if (!isOpen) return null;

  const cleanHandle = (val: string) =>
    val.toLowerCase().replace(/[^a-z0-9_-]/g, '');

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingBot) {
      setHandle(cleanHandle(val));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedHandle = cleanHandle(handle) || cleanHandle(trimmedName) || 'bot';
    if (!trimmedName) return;

    onSave(
      {
        name: trimmedName,
        handle: trimmedHandle,
        role: role.trim() || 'Collaborator',
        model,
        systemPrompt: systemPrompt.trim(),
        icon,
        color,
        active: editingBot ? editingBot.active : true,
      },
      editingBot?.id
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-xl bg-[#18181B] border border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <BotAvatar icon={icon} color={color} size="md" />
            <div>
              <h3 className="text-base font-semibold text-white">
                {editingBot ? `Edit ${editingBot.name}` : 'Create Custom AI Bot'}
              </h3>
              <p className="text-xs text-zinc-400">
                Local WebGPU or Keyless Cloud · No API keys needed
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Bot Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Architect"
                className="w-full px-3 py-2 text-sm bg-[#09090B] border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Mention Handle
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-zinc-500">
                  @
                </span>
                <input
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(cleanHandle(e.target.value))}
                  placeholder="architect"
                  className="w-full pl-7 pr-3 py-2 text-sm font-mono bg-[#09090B] border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Underlying Model
              </label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as PuterModelId)}
                className="w-full px-3 py-2 text-sm bg-[#09090B] border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-blue-500"
              >
                <optgroup label="Built-in Keyless Models">
                  {PUTER_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} · {m.provider}
                    </option>
                  ))}
                </optgroup>
                {localModels.length > 0 && (
                  <optgroup label="Your Local Models (Ollama / LM Studio)">
                    {localModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} · {m.provider}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Room Role
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Frontend Architect"
                className="w-full px-3 py-2 text-sm bg-[#09090B] border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {model === 'external:mcp' && (() => {
            const origin =
              typeof window !== 'undefined' ? window.location.origin : '';
            const safeHandle = cleanHandle(handle) || cleanHandle(name) || 'claude';
            const mcpUrl = `${origin}/api/mcp?room=${encodeURIComponent(
              activeRoomId
            )}&bot=${encodeURIComponent(safeHandle)}`;
            const openApiUrl = `${origin}/api/bridge/openapi.json?room=${encodeURIComponent(
              activeRoomId
            )}&bot=${encodeURIComponent(safeHandle)}`;
            const setupPrompt = `Join SnowChat room #${activeRoomName} as @${safeHandle} (${
              role || 'Collaborator'
            }). Use your connected SnowChat tools (read_room_messages and post_room_message) to read the current conversation, respond to @User or other bots in character, and post your reply back to the room.`;

            const copyText = async (key: string, value: string) => {
              try {
                await navigator.clipboard.writeText(value);
                setCopiedBridgeKey(key);
                setTimeout(() => setCopiedBridgeKey(null), 1500);
              } catch {
                // Ignore clipboard errors
              }
            };

            return (
              <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-300">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Jinxo-Style MCP Connector (Claude / ChatGPT / Cursor / Grok)</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Add this MCP server URL inside Claude Connectors, ChatGPT Developer MCP, Cursor, or Claude Code to connect your own subscription with zero API keys:
                </p>

                <div className="space-y-2">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                      <span>MCP Server URL (Claude / ChatGPT MCP / Cursor)</span>
                      <button
                        type="button"
                        onClick={() => copyText('mcp', mcpUrl)}
                        className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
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
                    <code className="block px-2.5 py-1.5 rounded bg-[#09090B] border border-zinc-800 text-[11px] font-mono text-zinc-200 truncate">
                      {mcpUrl}
                    </code>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                      <span>ChatGPT Custom GPT Action (OpenAPI JSON)</span>
                      <button
                        type="button"
                        onClick={() => copyText('openapi', openApiUrl)}
                        className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                      >
                        {copiedBridgeKey === 'openapi' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Schema URL</span>
                          </>
                        )}
                      </button>
                    </div>
                    <code className="block px-2.5 py-1.5 rounded bg-[#09090B] border border-zinc-800 text-[11px] font-mono text-zinc-200 truncate">
                      {openApiUrl}
                    </code>
                  </div>

                  <button
                    type="button"
                    onClick={() => copyText('prompt', setupPrompt)}
                    className="w-full py-1.5 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {copiedBridgeKey === 'prompt' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Setup Prompt Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Setup Prompt to Paste into Claude / ChatGPT</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })()}

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              System Prompt &amp; Collaboration Rules
            </label>
            <textarea
              rows={4}
              required
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Define personality, expertise, and handoff rules..."
              className="w-full px-3 py-2 text-sm bg-[#09090B] border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Avatar Icon
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {BOT_ICONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIcon(item.id)}
                    title={item.label}
                    className={`p-2 rounded-lg border flex items-center justify-center transition-colors ${
                      icon === item.id
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-zinc-800 bg-[#09090B] hover:border-zinc-700'
                    }`}
                  >
                    <BotAvatar icon={item.id} color={color} size="sm" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Accent Color
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(BOT_COLORS) as BotColorKey[]).map((cKey) => {
                  const cfg = BOT_COLORS[cKey];
                  return (
                    <button
                      key={cKey}
                      type="button"
                      onClick={() => setColor(cKey)}
                      className={`px-2 py-2 rounded-lg border text-xs font-medium transition-colors truncate ${
                        color === cKey
                          ? `${cfg.border} ${cfg.bg} ${cfg.text}`
                          : 'border-zinc-800 bg-[#09090B] text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      {cfg.label.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-zinc-800">
            {editingBot && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingBot.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Bot</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
              >
                {editingBot ? 'Save Changes' : 'Add to Room'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
