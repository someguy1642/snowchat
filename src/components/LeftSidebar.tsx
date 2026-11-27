import {
  Hash,
  MessageSquarePlus,
  Pencil,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PUTER_MODELS } from '../data/defaults';
import { Bot, Room } from '../types/chat';
import { BotAvatar } from './BotAvatar';

interface LeftSidebarProps {
  rooms: Room[];
  activeRoom: Room;
  speakingBotId: string | null;
  selectedInspectorBotId: string | null;
  onSelectRoom: (roomId: string) => void;
  onOpenNewRoom: () => void;
  onDeleteRoom: (roomId: string) => void;
  onOpenAddBot: () => void;
  onOpenEditBot: (bot: Bot) => void;
  onToggleBotActive: (botId: string) => void;
  onSelectInspectorBot: (botId: string) => void;
  onMentionBot: (handle: string) => void;
}

export function LeftSidebar({
  rooms,
  activeRoom,
  speakingBotId,
  selectedInspectorBotId,
  onSelectRoom,
  onOpenNewRoom,
  onDeleteRoom,
  onOpenAddBot,
  onOpenEditBot,
  onToggleBotActive,
  onSelectInspectorBot,
  onMentionBot,
}: LeftSidebarProps) {
  const getModelShortLabel = (modelId: string) => {
    const found = PUTER_MODELS.find((m) => m.id === modelId);
    return found ? found.label : modelId;
  };

  return (
    <aside className="w-full lg:w-[272px] shrink-0 bg-[#0C0C0F] border-r border-zinc-800 flex flex-col h-full min-h-0">
      {/* Rooms Section */}
      <div className="p-4 border-b border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-zinc-400 tracking-wide">
            Rooms
          </h2>
          <button
            type="button"
            onClick={onOpenNewRoom}
            title="Create new room"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
          {rooms.map((room) => {
            const isSelected = room.id === activeRoom.id;
            return (
              <div
                key={room.id}
                className={`group flex items-center justify-between rounded-lg transition-colors ${
                  isSelected
                    ? 'bg-zinc-800/90 text-white'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectRoom(room.id)}
                  className="flex-1 flex items-center gap-2 px-2.5 py-2 text-left min-w-0"
                >
                  <Hash
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-blue-400' : 'text-zinc-500'
                    }`}
                  />
                  <span className="text-sm font-medium truncate">
                    {room.name}
                  </span>
                  <span className="ml-auto text-[11px] font-mono tabular-nums text-zinc-500 shrink-0">
                    {room.messages.length}
                  </span>
                </button>
                {rooms.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteRoom(room.id);
                    }}
                    title={`Delete #${room.name}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 mr-1 text-zinc-500 hover:text-rose-400 rounded transition-opacity shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bots Roster Section */}
      <div className="flex-1 min-h-0 flex flex-col p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs font-semibold text-zinc-400 tracking-wide truncate">
              Bots in Room
            </h2>
            <span className="text-xs font-mono tabular-nums text-zinc-500">
              {activeRoom.bots.filter((b) => b.active).length}/
              {activeRoom.bots.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAddBot}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Bot</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
          {activeRoom.bots.length === 0 ? (
            <div className="p-4 rounded-lg border border-zinc-800 bg-zinc-900/50 text-center">
              <p className="text-xs text-zinc-400 mb-3">
                No AI bots in #{activeRoom.name} yet.
              </p>
              <button
                type="button"
                onClick={onOpenAddBot}
                className="px-3 py-1.5 text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-md transition-colors whitespace-nowrap"
              >
                Create First Bot
              </button>
            </div>
          ) : (
            activeRoom.bots.map((bot) => {
              const isSpeaking = speakingBotId === bot.id;
              const isInspected = selectedInspectorBotId === bot.id;
              return (
                <div
                  key={bot.id}
                  onClick={() => onSelectInspectorBot(bot.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectInspectorBot(bot.id);
                    }
                  }}
                  className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                    isSpeaking
                      ? 'bg-[#18181B] border-blue-500/50'
                      : isInspected
                      ? 'bg-[#18181B] border-zinc-700'
                      : 'bg-[#121216] border-zinc-800/90 hover:border-zinc-700'
                  } ${!bot.active ? 'opacity-55' : ''}`}
                >
                  <div className="flex items-start gap-2.5">
                    <BotAvatar
                      icon={bot.icon}
                      color={bot.color}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-medium text-zinc-100 truncate">
                          {bot.name}
                        </span>
                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onToggleBotActive(bot.id)}
                            title={
                              bot.active
                                ? `Mute @${bot.handle}`
                                : `Activate @${bot.handle}`
                            }
                            className="p-1 text-zinc-400 hover:text-zinc-100 rounded hover:bg-zinc-800 transition-colors"
                          >
                            {bot.active ? (
                              <Volume2 className="w-3.5 h-3.5 text-zinc-300" />
                            ) : (
                              <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenEditBot(bot)}
                            title={`Edit ${bot.name}`}
                            className="p-1 text-zinc-400 hover:text-zinc-100 rounded hover:bg-zinc-800 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-0.5 truncate">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMentionBot(bot.handle);
                          }}
                          className="font-mono text-blue-400 hover:text-blue-300 transition-colors"
                          title={`Mention @${bot.handle}`}
                        >
                          @{bot.handle}
                        </button>
                        <span aria-hidden="true" className="text-zinc-600">
                          ·
                        </span>
                        <span className="truncate">
                          {getModelShortLabel(bot.model)}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-500 mt-1 truncate">
                        {isSpeaking ? 'Generating reply…' : bot.role}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
