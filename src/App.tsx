import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Eye, Hash, Link2, MessageSquare, Plus, Terminal } from 'lucide-react';
import { BotModal } from './components/BotModal';
import { GoogleChatConfirmModal } from './components/GoogleChatConfirmModal';
import { GroupChatPane } from './components/GroupChatPane';
import { LeftSidebar } from './components/LeftSidebar';
import { RightInspectorPane, RightTab } from './components/RightInspectorPane';
import { RoomModal } from './components/RoomModal';
import { DEFAULT_ROOMS, normalizeLegacyModelId } from './data/defaults';
import {
  googleSignIn,
  initAuth,
  listChatSpaces,
  listSpaceMessages,
  logoutGoogleChat,
  postSpaceMessage,
} from './lib/firebaseChatAuth';
import {
  callBotApi,
  extractCodeFromContent,
  extractMentions,
  syncRoomWithBridge,
} from './lib/aiEngine';
import {
  Bot,
  ChatMessage,
  CollaborationMode,
  ExtractedCodeBlock,
  GoogleChatMessage,
  GoogleChatSpace,
  Room,
} from './types/chat';

const STORAGE_KEY = 'snowchat_workspace_v1';

function loadInitialRooms(): Room[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Room[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((room) => ({
          ...room,
          bots: room.bots.map((b) => ({
            ...b,
            model: normalizeLegacyModelId(b.model),
          })),
        }));
      }
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_ROOMS;
}

export default function App() {
  const [rooms, setRooms] = useState<Room[]>(loadInitialRooms);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    () => loadInitialRooms()[0]?.id ?? DEFAULT_ROOMS[0].id
  );
  const [inputValue, setInputValue] = useState('');
  const [rightTab, setRightTab] = useState<RightTab>('preview');
  const [mobilePane, setMobilePane] = useState<'rooms' | 'chat' | 'inspector'>('chat');

  // Modals
  const [isBotModalOpen, setIsBotModalOpen] = useState(false);
  const [editingBot, setEditingBot] = useState<Bot | null>(null);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);

  // Inspector & Preview State
  const [selectedInspectorBotId, setSelectedInspectorBotId] = useState<string | null>(null);
  const [activeCodeMessageId, setActiveCodeMessageId] = useState<string | null>(null);
  const [manualPreviewBlock, setManualPreviewBlock] = useState<ExtractedCodeBlock | null>(null);

  // Orchestration State
  const [isOrchestrating, setIsOrchestrating] = useState(false);
  const [speakingBotId, setSpeakingBotId] = useState<string | null>(null);
  const [speakingStatus, setSpeakingStatus] = useState<string | null>(null);
  const [activeTurnCount, setActiveTurnCount] = useState(0);
  const stopRequestedRef = useRef(false);
  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;

  // Google Chat State (Token kept in-memory via firebaseChatAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState(true);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState(false);
  const [chatSpaces, setChatSpaces] = useState<GoogleChatSpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<GoogleChatSpace | null>(null);
  const [spaceMessages, setSpaceMessages] = useState<GoogleChatMessage[]>([]);
  const [isLoadingSpaces, setIsLoadingSpaces] = useState(false);
  const [isLoadingSpaceMessages, setIsLoadingSpaceMessages] = useState(false);
  const [googleChatError, setGoogleChatError] = useState<Error | null>(null);

  // Pending confirmation for posting to Google Chat
  const [pendingGooglePost, setPendingGooglePost] = useState<{
    space: GoogleChatSpace;
    text: string;
  } | null>(null);
  const [isSendingGooglePost, setIsSendingGooglePost] = useState(false);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? rooms[0],
    [rooms, activeRoomId]
  );

  // Persist rooms in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
    } catch {
      // Ignore storage quota errors
    }
  }, [rooms]);

  // Reset preview selection when switching rooms
  useEffect(() => {
    setActiveCodeMessageId(null);
    setManualPreviewBlock(null);
    setSelectedInspectorBotId(activeRoom?.bots[0]?.id ?? null);
  }, [activeRoomId]);

  // Poll server room bridge for replies posted via MCP / ChatGPT Actions
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const current = roomsRef.current.find((r) => r.id === activeRoomId);
      if (!current) return;
      const incoming = await syncRoomWithBridge(current);
      if (cancelled || incoming.length === 0) return;

      setRooms((prev) =>
        prev.map((r) => {
          if (r.id !== current.id) return r;
          const existingIds = new Set(r.messages.map((m) => m.id));
          const unique = incoming.filter((m) => !existingIds.has(m.id));
          if (unique.length === 0) return r;
          const latestCode = [...unique]
            .reverse()
            .find((m) => m.codeBlock?.isPreviewable);
          if (latestCode?.codeBlock) {
            setManualPreviewBlock(latestCode.codeBlock);
            setActiveCodeMessageId(latestCode.id);
            setRightTab('preview');
          }
          return {
            ...r,
            messages: [...r.messages, ...unique],
          };
        })
      );
    };

    void poll();
    const interval = setInterval(() => void poll(), 2500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeRoomId]);

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Latest previewable block in the active room
  const latestRoomPreview = useMemo(() => {
    if (manualPreviewBlock) return manualPreviewBlock;
    const withCode = [...activeRoom.messages]
      .reverse()
      .find((m) => m.codeBlock?.isPreviewable);
    return withCode?.codeBlock ?? null;
  }, [activeRoom.messages, manualPreviewBlock]);

  const effectiveCodeMessageId = useMemo(() => {
    if (activeCodeMessageId) return activeCodeMessageId;
    const withCode = [...activeRoom.messages]
      .reverse()
      .find((m) => m.codeBlock?.isPreviewable);
    return withCode?.id ?? null;
  }, [activeCodeMessageId, activeRoom.messages]);

  // Google Chat Auth & Spaces Loading
  const refreshGoogleSpaces = useCallback(async () => {
    setIsLoadingSpaces(true);
    setGoogleChatError(null);
    try {
      const spaces = await listChatSpaces();
      setChatSpaces(spaces);
      if (spaces.length > 0 && !selectedSpace) {
        const first = spaces[0];
        setSelectedSpace(first);
        setIsLoadingSpaceMessages(true);
        try {
          const msgs = await listSpaceMessages(first.name);
          setSpaceMessages(msgs);
        } finally {
          setIsLoadingSpaceMessages(false);
        }
      }
    } catch (err) {
      setGoogleChatError(err as Error);
    } finally {
      setIsLoadingSpaces(false);
    }
  }, [selectedSpace]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsGoogleAuth(false);
        void refreshGoogleSpaces();
      },
      () => {
        setGoogleUser(null);
        setNeedsGoogleAuth(true);
        setChatSpaces([]);
        setSelectedSpace(null);
        setSpaceMessages([]);
      }
    );
    return () => unsubscribe();
  }, [refreshGoogleSpaces]);

  const handleGoogleLogin = async () => {
    setIsLoggingInGoogle(true);
    setGoogleChatError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setGoogleUser(result.user);
        setNeedsGoogleAuth(false);
        await refreshGoogleSpaces();
      }
    } catch (err) {
      setGoogleChatError(err as Error);
    } finally {
      setIsLoggingInGoogle(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutGoogleChat();
    setGoogleUser(null);
    setNeedsGoogleAuth(true);
    setChatSpaces([]);
    setSelectedSpace(null);
    setSpaceMessages([]);
    setGoogleChatError(null);
  };

  const handleSelectSpace = async (space: GoogleChatSpace) => {
    setSelectedSpace(space);
    setIsLoadingSpaceMessages(true);
    setGoogleChatError(null);
    try {
      const msgs = await listSpaceMessages(space.name);
      setSpaceMessages(msgs);
    } catch (err) {
      setGoogleChatError(err as Error);
    } finally {
      setIsLoadingSpaceMessages(false);
    }
  };

  const handleImportSpaceMessages = (
    space: GoogleChatSpace,
    messages: GoogleChatMessage[]
  ) => {
    if (messages.length === 0) return;
    const summaryLines = messages
      .slice(-10)
      .map(
        (m) =>
          `- ${m.sender?.displayName || 'Member'}: ${
            m.text || m.formattedText || '(Attachment)'
          }`
      )
      .join('\n');

    const importMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: activeRoom.id,
      senderType: 'system',
      senderId: 'google-chat',
      senderName: `Google Chat · ${space.displayName || space.name}`,
      senderHandle: 'GoogleChat',
      timestamp: Date.now(),
      content: `Imported ${Math.min(messages.length, 10)} message(s) from Google Chat space "${
        space.displayName || space.name
      }":\n\n${summaryLines}`,
    };

    updateRoomById(activeRoom.id, (r) => ({
      ...r,
      messages: [...r.messages, importMsg],
    }));
    setMobilePane('chat');
    showToast(`Imported thread into #${activeRoom.name}`);
  };

  const handleRequestSendMessageToGoogleChat = (msg: ChatMessage) => {
    if (needsGoogleAuth || !selectedSpace) {
      setRightTab('google_chat');
      setMobilePane('inspector');
      showToast(
        needsGoogleAuth
          ? 'Sign in with Google Chat on the right panel first.'
          : 'Select a Google Chat space to post to.'
      );
      return;
    }
    const formatted = `[#${activeRoom.name} · ${msg.senderName}]\n${msg.content}`;
    setPendingGooglePost({ space: selectedSpace, text: formatted });
  };

  const handleConfirmSendGooglePost = async () => {
    if (!pendingGooglePost) return;
    setIsSendingGooglePost(true);
    setGoogleChatError(null);
    try {
      await postSpaceMessage(pendingGooglePost.space.name, pendingGooglePost.text);
      const targetSpace = pendingGooglePost.space;
      setPendingGooglePost(null);
      showToast(
        `Sent to Google Chat (${targetSpace.displayName || targetSpace.name})`
      );
      if (selectedSpace?.name === targetSpace.name) {
        const msgs = await listSpaceMessages(targetSpace.name);
        setSpaceMessages(msgs);
      }
    } catch (err) {
      setGoogleChatError(err as Error);
      setPendingGooglePost(null);
      setRightTab('google_chat');
    } finally {
      setIsSendingGooglePost(false);
    }
  };

  // Helper to update a specific room cleanly
  const updateRoomById = useCallback(
    (roomId: string, updater: (room: Room) => Room) => {
      setRooms((prev) => prev.map((r) => (r.id === roomId ? updater(r) : r)));
    },
    []
  );

  // Room CRUD
  const handleCreateRoom = (name: string, description: string) => {
    const newRoom: Room = {
      id: `room-${Date.now()}`,
      name,
      description,
      collaborationMode: 'autonomous',
      maxAutonomousTurns: 3,
      bots: activeRoom.bots.map((b) => ({
        ...b,
        id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      })),
      messages: [],
    };
    setRooms((prev) => [...prev, newRoom]);
    setActiveRoomId(newRoom.id);
  };

  const handleDeleteRoom = (roomId: string) => {
    if (rooms.length <= 1) return;
    const remaining = rooms.filter((r) => r.id !== roomId);
    setRooms(remaining);
    if (activeRoomId === roomId && remaining[0]) {
      setActiveRoomId(remaining[0].id);
    }
  };

  // Bot CRUD
  const handleSaveBot = (botData: Omit<Bot, 'id'>, existingId?: string) => {
    updateRoomById(activeRoom.id, (room) => {
      if (existingId) {
        return {
          ...room,
          bots: room.bots.map((b) =>
            b.id === existingId ? { ...botData, id: existingId } : b
          ),
        };
      }
      const newBot: Bot = {
        ...botData,
        id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      return {
        ...room,
        bots: [...room.bots, newBot],
      };
    });
  };

  const handleDeleteBot = (botId: string) => {
    updateRoomById(activeRoom.id, (room) => ({
      ...room,
      bots: room.bots.filter((b) => b.id !== botId),
    }));
  };

  const handleToggleBotActive = (botId: string) => {
    updateRoomById(activeRoom.id, (room) => ({
      ...room,
      bots: room.bots.map((b) =>
        b.id === botId ? { ...b, active: !b.active } : b
      ),
    }));
  };

  const handleUpdateBotPrompt = (botId: string, systemPrompt: string) => {
    updateRoomById(activeRoom.id, (room) => ({
      ...room,
      bots: room.bots.map((b) =>
        b.id === botId ? { ...b, systemPrompt } : b
      ),
    }));
  };

  const handleQuickAddMcpBot = (preset: {
    name: string;
    handle: string;
    role: string;
    color: Bot['color'];
    icon: Bot['icon'];
  }) => {
    const existing = activeRoom.bots.find(
      (b) => b.handle.toLowerCase() === preset.handle.toLowerCase()
    );
    updateRoomById(activeRoom.id, (room) => {
      if (existing) {
        return {
          ...room,
          bots: room.bots.map((b) =>
            b.id === existing.id
              ? { ...b, model: 'external:mcp', active: true }
              : b
          ),
        };
      }
      const newBot: Bot = {
        id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: preset.name,
        handle: preset.handle,
        role: preset.role,
        model: 'external:mcp',
        systemPrompt: `You are ${preset.name} connected via MCP Bridge in #${room.name}. Read the room messages and post concise, helpful replies.`,
        icon: preset.icon,
        color: preset.color,
        active: true,
      };
      return {
        ...room,
        bots: [...room.bots, newBot],
      };
    });
    showToast(
      existing
        ? `Switched @${preset.handle} to MCP Bridge`
        : `Added @${preset.handle} to #${activeRoom.name}`
    );
  };

  const handlePostExternalBotReply = (
    preset: {
      name: string;
      handle: string;
      role: string;
      color: Bot['color'];
      icon: Bot['icon'];
    },
    content: string
  ) => {
    const codeBlock = extractCodeFromContent(content);
    const existing = activeRoom.bots.find(
      (b) => b.handle.toLowerCase() === preset.handle.toLowerCase()
    );
    const botId =
      existing?.id ??
      `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const botMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: activeRoom.id,
      senderType: 'bot',
      senderId: botId,
      senderName: existing?.name ?? preset.name,
      senderHandle: existing?.handle ?? preset.handle,
      model: 'external:mcp',
      timestamp: Date.now(),
      content,
      codeBlock,
    };

    updateRoomById(activeRoom.id, (room) => {
      const nextBots = existing
        ? room.bots
        : [
            ...room.bots,
            {
              id: botId,
              name: preset.name,
              handle: preset.handle,
              role: preset.role,
              model: 'external:mcp' as const,
              systemPrompt: `You are ${preset.name} connected in #${room.name}.`,
              icon: preset.icon,
              color: preset.color,
              active: true,
            },
          ];
      return {
        ...room,
        bots: nextBots,
        messages: [...room.messages, botMsg],
      };
    });

    if (codeBlock?.isPreviewable) {
      setManualPreviewBlock(codeBlock);
      setActiveCodeMessageId(botMsg.id);
      setRightTab('preview');
    }
    setMobilePane('chat');
    showToast(`Posted reply from @${existing?.handle ?? preset.handle}`);
  };

  // Multi-Bot Orchestration Engine
  const executeSingleBotTurn = useCallback(
    async (roomId: string, bot: Bot): Promise<ChatMessage | null> => {
      if (stopRequestedRef.current) return null;

      setSpeakingBotId(bot.id);
      setSpeakingStatus(null);
      setSelectedInspectorBotId(bot.id);

      const latestRoom =
        roomsRef.current.find((r) => r.id === roomId) ?? activeRoom;

      try {
        if (bot.model === 'external:mcp') {
          await syncRoomWithBridge(latestRoom);
          const waitingMsg: ChatMessage = {
            id: `msg-wait-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            roomId,
            senderType: 'system',
            senderId: 'mcp-bridge',
            senderName: `MCP Bridge · @${bot.handle}`,
            senderHandle: bot.handle,
            timestamp: Date.now(),
            content: `Synced room transcript to MCP Bridge for @${bot.handle}. Ask your connected Claude / ChatGPT / Cursor / Grok session to read_room_messages and post_room_message — its reply will appear here automatically.`,
          };
          updateRoomById(roomId, (r) => ({
            ...r,
            messages: [...r.messages, waitingMsg],
          }));
          return null;
        }

        const replyText = await callBotApi(
          bot,
          latestRoom,
          latestRoom.messages,
          (status) => {
            if (!stopRequestedRef.current) setSpeakingStatus(status);
          }
        );
        if (stopRequestedRef.current) return null;

        const codeBlock = extractCodeFromContent(replyText);
        const botMessage: ChatMessage = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomId,
          senderType: 'bot',
          senderId: bot.id,
          senderName: bot.name,
          senderHandle: bot.handle,
          model: bot.model,
          timestamp: Date.now(),
          content: replyText,
          codeBlock,
        };

        updateRoomById(roomId, (r) => ({
          ...r,
          messages: [...r.messages, botMessage],
        }));

        if (codeBlock?.isPreviewable) {
          setManualPreviewBlock(codeBlock);
          setActiveCodeMessageId(botMessage.id);
          setRightTab('preview');
        }

        return botMessage;
      } catch (err) {
        if (stopRequestedRef.current) return null;
        const errMessage =
          err instanceof Error
            ? err.message
            : `Failed to generate response for ${bot.name}.`;
        const errorMsg: ChatMessage = {
          id: `msg-err-${Date.now()}`,
          roomId,
          senderType: 'bot',
          senderId: bot.id,
          senderName: bot.name,
          senderHandle: bot.handle,
          model: bot.model,
          timestamp: Date.now(),
          content: '',
          error: errMessage,
        };
        updateRoomById(roomId, (r) => ({
          ...r,
          messages: [...r.messages, errorMsg],
        }));
        return null;
      } finally {
        setSpeakingBotId(null);
        setSpeakingStatus(null);
      }
    },
    [activeRoom, updateRoomById]
  );

  const runTurnSequence = useCallback(
    async (roomId: string, initialQueue: Bot[], mode: CollaborationMode, maxTurns: number) => {
      if (initialQueue.length === 0) return;

      stopRequestedRef.current = false;
      setIsOrchestrating(true);
      setActiveTurnCount(0);

      try {
        const queue = [...initialQueue];
        let turn = 0;

        while (queue.length > 0 && !stopRequestedRef.current) {
          if (mode === 'autonomous' && turn >= maxTurns) break;

          const nextBot = queue.shift()!;
          turn += 1;
          setActiveTurnCount(turn);

          const reply = await executeSingleBotTurn(roomId, nextBot);
          if (!reply || stopRequestedRef.current) break;

          if (mode === 'autonomous' && turn < maxTurns && queue.length === 0) {
            const currentRoom =
              roomsRef.current.find((r) => r.id === roomId) ?? activeRoom;
            const mentioned = extractMentions(reply.content, currentRoom.bots).filter(
              (b) => b.id !== nextBot.id
            );
            if (mentioned.length > 0) {
              queue.push(mentioned[0]);
            }
          }
        }
      } finally {
        setIsOrchestrating(false);
        setSpeakingBotId(null);
        setActiveTurnCount(0);
      }
    },
    [activeRoom, executeSingleBotTurn]
  );

  const getNextRotationBot = (room: Room): Bot | null => {
    const activeBots = room.bots.filter((b) => b.active);
    if (activeBots.length === 0) return null;
    const lastBotMsg = [...room.messages]
      .reverse()
      .find((m) => m.senderType === 'bot');
    if (!lastBotMsg) return activeBots[0];
    const lastIdx = activeBots.findIndex((b) => b.id === lastBotMsg.senderId);
    if (lastIdx === -1) return activeBots[0];
    return activeBots[(lastIdx + 1) % activeBots.length];
  };

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: activeRoom.id,
      senderType: 'user',
      senderId: 'user',
      senderName: 'You',
      senderHandle: 'User',
      timestamp: Date.now(),
      content: text,
    };

    const updatedRoom: Room = {
      ...activeRoom,
      messages: [...activeRoom.messages, userMsg],
    };

    // Update both state and ref synchronously before orchestration reads transcript
    roomsRef.current = roomsRef.current.map((r) =>
      r.id === activeRoom.id ? updatedRoom : r
    );
    setRooms((prev) =>
      prev.map((r) => (r.id === activeRoom.id ? updatedRoom : r))
    );
    setInputValue('');

    const activeBots = updatedRoom.bots.filter((b) => b.active);
    if (activeBots.length === 0) return;

    const mentioned = extractMentions(text, updatedRoom.bots);
    let queue: Bot[] = [];

    if (mentioned.length > 0) {
      queue = mentioned;
    } else if (updatedRoom.collaborationMode === 'round_robin') {
      queue = activeBots;
    } else {
      const nextBot = getNextRotationBot(updatedRoom);
      if (nextBot) queue = [nextBot];
    }

    await runTurnSequence(
      updatedRoom.id,
      queue,
      updatedRoom.collaborationMode,
      updatedRoom.maxAutonomousTurns
    );
  };

  const handleStepNextTurn = async () => {
    if (isOrchestrating) return;
    const nextBot = getNextRotationBot(activeRoom);
    if (!nextBot) return;
    await runTurnSequence(
      activeRoom.id,
      [nextBot],
      'manual',
      1
    );
  };

  const handleRetryBotTurn = async (botId: string) => {
    if (isOrchestrating) return;
    const targetBot = activeRoom.bots.find((b) => b.id === botId && b.active);
    if (!targetBot) return;
    await runTurnSequence(activeRoom.id, [targetBot], 'manual', 1);
  };

  const handleStopOrchestration = () => {
    stopRequestedRef.current = true;
    setIsOrchestrating(false);
    setSpeakingBotId(null);
  };

  const handleInsertMention = (handle: string) => {
    const spacer =
      inputValue.length > 0 && !inputValue.endsWith(' ') ? ' ' : '';
    setInputValue((prev) => `${prev}${spacer}@${handle} `);
    setMobilePane('chat');
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Top Bar Contract: Brand wordmark — Nav Links — Primary Action */}
      <header className="h-13 px-5 border-b border-zinc-800 bg-[#09090B] flex items-center justify-between gap-8 shrink-0">
        <span className="text-base font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          SnowChat
        </span>

        {/* Desktop Nav Links */}
        <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => setRightTab('preview')}
            className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
              rightTab === 'preview'
                ? 'text-white underline underline-offset-4 decoration-blue-500'
                : 'hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Live Preview</span>
          </button>

          <button
            type="button"
            onClick={() => setRightTab('inspector')}
            className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
              rightTab === 'inspector'
                ? 'text-white underline underline-offset-4 decoration-blue-500'
                : 'hover:text-zinc-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Context Queue</span>
          </button>

          <button
            type="button"
            onClick={() => setRightTab('connect_ai')}
            className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
              rightTab === 'connect_ai'
                ? 'text-white underline underline-offset-4 decoration-blue-500'
                : 'hover:text-zinc-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Connect AI</span>
          </button>

          <button
            type="button"
            onClick={() => setRightTab('google_chat')}
            className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
              rightTab === 'google_chat'
                ? 'text-white underline underline-offset-4 decoration-blue-500'
                : 'hover:text-zinc-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Google Chat</span>
          </button>
        </nav>

        {/* Mobile/Tablet Pane Switcher */}
        <div className="flex lg:hidden items-center gap-1 p-0.5 bg-[#18181B] border border-zinc-800 rounded-lg">
          <button
            type="button"
            onClick={() => setMobilePane('rooms')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
              mobilePane === 'rooms' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
            }`}
          >
            Rooms
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('chat')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
              mobilePane === 'chat' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('inspector')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
              mobilePane === 'inspector' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
            }`}
          >
            Preview
          </button>
        </div>

        {/* Single Primary Action */}
        <button
          type="button"
          onClick={() => {
            setEditingBot(null);
            setIsBotModalOpen(true);
          }}
          className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-zinc-100 hover:bg-white text-zinc-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Bot</span>
        </button>
      </header>

      {/* 3-Pane Workspace */}
      <main className="flex-1 min-h-0 flex overflow-hidden relative">
        <div
          className={`${
            mobilePane === 'rooms' ? 'flex w-full' : 'hidden'
          } lg:flex lg:w-auto h-full min-h-0`}
        >
          <LeftSidebar
            rooms={rooms}
            activeRoom={activeRoom}
            speakingBotId={speakingBotId}
            selectedInspectorBotId={selectedInspectorBotId}
            onSelectRoom={(roomId) => {
              setActiveRoomId(roomId);
              setMobilePane('chat');
            }}
            onOpenNewRoom={() => setIsRoomModalOpen(true)}
            onDeleteRoom={handleDeleteRoom}
            onOpenAddBot={() => {
              setEditingBot(null);
              setIsBotModalOpen(true);
            }}
            onOpenEditBot={(bot) => {
              setEditingBot(bot);
              setIsBotModalOpen(true);
            }}
            onToggleBotActive={handleToggleBotActive}
            onSelectInspectorBot={(botId) => {
              setSelectedInspectorBotId(botId);
              setRightTab('inspector');
            }}
            onMentionBot={handleInsertMention}
          />
        </div>

        <div
          className={`${
            mobilePane === 'chat' ? 'flex flex-1' : 'hidden'
          } lg:flex lg:flex-1 min-w-0 h-full min-h-0`}
        >
          <GroupChatPane
            room={activeRoom}
            inputValue={inputValue}
            onInputChange={setInputValue}
            isOrchestrating={isOrchestrating}
            speakingBotId={speakingBotId}
            speakingStatus={speakingStatus}
            activeTurnCount={activeTurnCount}
            activeCodeMessageId={effectiveCodeMessageId}
            onSendMessage={handleSendMessage}
            onStopOrchestration={handleStopOrchestration}
            onStepNextTurn={handleStepNextTurn}
            onChangeMode={(mode) =>
              updateRoomById(activeRoom.id, (r) => ({
                ...r,
                collaborationMode: mode,
              }))
            }
            onChangeMaxTurns={(maxTurns) =>
              updateRoomById(activeRoom.id, (r) => ({
                ...r,
                maxAutonomousTurns: maxTurns,
              }))
            }
            onLoadCodeInPreview={(msgId, block) => {
              setActiveCodeMessageId(msgId);
              setManualPreviewBlock(block);
              setRightTab('preview');
              setMobilePane('inspector');
            }}
            onClearRoom={() => {
              updateRoomById(activeRoom.id, (r) => ({ ...r, messages: [] }));
              setActiveCodeMessageId(null);
              setManualPreviewBlock(null);
            }}
            onRetryBotTurn={handleRetryBotTurn}
            onRequestSendToGoogleChat={handleRequestSendMessageToGoogleChat}
          />
        </div>

        <div
          className={`${
            mobilePane === 'inspector' ? 'flex w-full' : 'hidden'
          } lg:flex lg:w-auto h-full min-h-0`}
        >
          <RightInspectorPane
            activeTab={rightTab}
            onChangeTab={setRightTab}
            room={activeRoom}
            previewBlock={latestRoomPreview}
            selectedBotId={selectedInspectorBotId}
            speakingBotId={speakingBotId}
            onSelectBotId={setSelectedInspectorBotId}
            onUpdateBotPrompt={handleUpdateBotPrompt}
            onQuickAddMcpBot={handleQuickAddMcpBot}
            onPostExternalBotReply={handlePostExternalBotReply}
            googleUser={googleUser}
            needsGoogleAuth={needsGoogleAuth}
            isLoggingInGoogle={isLoggingInGoogle}
            onGoogleLogin={handleGoogleLogin}
            onGoogleLogout={handleGoogleLogout}
            chatSpaces={chatSpaces}
            selectedSpace={selectedSpace}
            spaceMessages={spaceMessages}
            isLoadingSpaces={isLoadingSpaces}
            isLoadingSpaceMessages={isLoadingSpaceMessages}
            googleChatError={googleChatError}
            onRefreshSpaces={refreshGoogleSpaces}
            onSelectSpace={handleSelectSpace}
            onImportSpaceMessages={handleImportSpaceMessages}
            onRequestSendToSpace={(space, text) =>
              setPendingGooglePost({ space, text })
            }
          />
        </div>

        {/* Floating Toast Notice */}
        {toastNotice && (
          <div className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-lg bg-[#18181B] border border-zinc-700 text-xs font-medium text-zinc-100 shadow-xl flex items-center gap-2">
            <Hash className="w-3.5 h-3.5 text-blue-400" />
            <span>{toastNotice}</span>
          </div>
        )}
      </main>

      {/* Modals */}
      <BotModal
        isOpen={isBotModalOpen}
        editingBot={editingBot}
        activeRoomId={activeRoom.id}
        activeRoomName={activeRoom.name}
        onClose={() => {
          setIsBotModalOpen(false);
          setEditingBot(null);
        }}
        onSave={handleSaveBot}
        onDelete={handleDeleteBot}
      />

      <RoomModal
        isOpen={isRoomModalOpen}
        onClose={() => setIsRoomModalOpen(false)}
        onCreate={handleCreateRoom}
      />

      <GoogleChatConfirmModal
        isOpen={Boolean(pendingGooglePost)}
        space={pendingGooglePost?.space ?? null}
        messageText={pendingGooglePost?.text ?? ''}
        isSending={isSendingGooglePost}
        onCancel={() => setPendingGooglePost(null)}
        onConfirm={handleConfirmSendGooglePost}
      />
    </div>
  );
}
