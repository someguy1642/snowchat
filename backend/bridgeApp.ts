import express from 'express';
import fs from 'node:fs';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const BRIDGE_STATE_FILE = '/tmp/snowchat-bridge.json';

export interface BridgeBot {
  id: string;
  name: string;
  handle: string;
  role: string;
  model: string;
  active: boolean;
}

export interface BridgeMessage {
  id: string;
  roomId: string;
  senderType: 'user' | 'bot' | 'system';
  senderId: string;
  senderName: string;
  senderHandle: string;
  model?: string;
  content: string;
  timestamp: number;
}

export interface BridgeRoom {
  id: string;
  name: string;
  description: string;
  bots: BridgeBot[];
  messages: BridgeMessage[];
}

const bridgeRooms = new Map<string, BridgeRoom>();

function getKvConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    return { url: url.replace(/\/$/, ''), token };
  }
  return null;
}

function loadLocalBridgeState() {
  try {
    if (fs.existsSync(BRIDGE_STATE_FILE)) {
      const raw = fs.readFileSync(BRIDGE_STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, BridgeRoom>;
      for (const [k, v] of Object.entries(parsed)) {
        bridgeRooms.set(k, v);
      }
    }
  } catch {
    // Ignore corrupt bridge cache
  }
}

function saveLocalBridgeState() {
  try {
    const obj: Record<string, BridgeRoom> = {};
    for (const [k, v] of bridgeRooms.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(BRIDGE_STATE_FILE, JSON.stringify(obj), 'utf-8');
  } catch {
    // Ignore persistence errors
  }
}

async function loadRoomAsync(roomKey: string): Promise<BridgeRoom> {
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(
        `${kv.url}/get/${encodeURIComponent(`snowchat:room:${roomKey}`)}`,
        { headers: { Authorization: `Bearer ${kv.token}` } }
      );
      if (res.ok) {
        const data = (await res.json()) as { result?: string | null };
        if (data.result) {
          const parsed = JSON.parse(data.result) as BridgeRoom;
          bridgeRooms.set(parsed.id, parsed);
          return parsed;
        }
      }
    } catch {
      // Fallback to local state
    }
  }
  return getOrCreateBridgeRoom(roomKey);
}

async function saveRoomAsync(room: BridgeRoom): Promise<void> {
  bridgeRooms.set(room.id, room);
  saveLocalBridgeState();

  const kv = getKvConfig();
  if (kv) {
    try {
      await fetch(
        `${kv.url}/set/${encodeURIComponent(`snowchat:room:${room.id}`)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${kv.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(room),
        }
      );
    } catch {
      // Ignore KV write failure
    }
  }
}

function getOrCreateBridgeRoom(roomKey: string): BridgeRoom {
  const byId = bridgeRooms.get(roomKey);
  if (byId) return byId;

  for (const room of bridgeRooms.values()) {
    if (room.name.toLowerCase() === roomKey.toLowerCase()) {
      return room;
    }
  }

  const created: BridgeRoom = {
    id: roomKey,
    name: roomKey.replace(/^room-/, ''),
    description: 'External AI connected room',
    bots: [],
    messages: [],
  };
  bridgeRooms.set(roomKey, created);
  return created;
}

async function appendExternalMessage(
  roomKey: string,
  botHandle: string,
  content: string,
  botName?: string
): Promise<BridgeMessage> {
  const room = await loadRoomAsync(roomKey);
  const cleanHandle = botHandle.replace(/^@/, '').trim() || 'external';
  const matchedBot = room.bots.find(
    (b) => b.handle.toLowerCase() === cleanHandle.toLowerCase()
  );

  const msg: BridgeMessage = {
    id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    roomId: room.id,
    senderType: 'bot',
    senderId: matchedBot?.id ?? `ext-${cleanHandle}`,
    senderName: botName || matchedBot?.name || cleanHandle,
    senderHandle: matchedBot?.handle ?? cleanHandle,
    model: 'external:mcp',
    content: content.trim(),
    timestamp: Date.now(),
  };

  room.messages.push(msg);
  if (room.messages.length > 200) {
    room.messages = room.messages.slice(-200);
  }
  await saveRoomAsync(room);
  return msg;
}

function formatTranscript(room: BridgeRoom, limit = 20): string {
  const slice = room.messages.slice(-Math.max(1, Math.min(limit, 50)));
  if (slice.length === 0) {
    return `(Room #${room.name} has no messages yet.)`;
  }
  return slice
    .map((m) => {
      const prefix =
        m.senderType === 'user'
          ? '@User'
          : m.senderType === 'system'
          ? '@System'
          : `@${m.senderHandle}`;
      return `${prefix}: ${m.content}`;
    })
    .join('\n\n');
}

interface ResolvedModelConfig {
  model: string;
  thinkingLevel: ThinkingLevel;
}

function resolveModelConfig(requestedModel: string): ResolvedModelConfig {
  switch (requestedModel) {
    case 'gemini-4-hydrogen:xhigh':
    case 'o3-mini':
    case 'gemini-2.5-pro':
      return {
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.XHIGH,
      };
    case 'gemini-4-hydrogen:low':
    case 'grok-3':
      return {
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.LOW,
      };
    case 'gemini-3.1-flash-lite':
    case 'claude-3-5-haiku':
    case 'gemini-2.5-flash':
      return {
        model: 'gemini-3.1-flash-lite',
        thinkingLevel: ThinkingLevel.MINIMAL,
      };
    case 'gemini-4-hydrogen':
    case 'claude-3-7-sonnet':
    case 'gpt-4o':
    default:
      return {
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.HIGH,
      };
  }
}

export function createBridgeApp() {
  loadLocalBridgeState();
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Permissive CORS for external MCP / ChatGPT Action connectors
  app.use(['/api/mcp', '/api/bridge'], (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Mcp-Session-Id'
    );
    res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  // Prevent SPA fallback from returning HTML 200 on MCP OAuth discovery probes
  app.all('/.well-known/*', (_req, res) => {
    return res.status(404).json({ error: 'Authentication not required' });
  });

  // Sync browser room state & pull any external MCP/Action messages
  app.post('/api/bridge/rooms/:roomId/sync', async (req, res) => {
    const { roomId } = req.params;
    const body = req.body as {
      name?: string;
      description?: string;
      bots?: BridgeBot[];
      messages?: BridgeMessage[];
    };

    const existing = await loadRoomAsync(roomId);
    if (body.name) existing.name = body.name;
    if (body.description) existing.description = body.description;
    if (Array.isArray(body.bots)) existing.bots = body.bots;

    const incoming = Array.isArray(body.messages) ? body.messages : [];
    const mergedMap = new Map<string, BridgeMessage>();

    for (const m of incoming) {
      mergedMap.set(m.id, m);
    }
    for (const m of existing.messages) {
      if (!mergedMap.has(m.id)) {
        mergedMap.set(m.id, m);
      }
    }

    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => a.timestamp - b.timestamp
    );
    existing.messages = merged.slice(-200);
    await saveRoomAsync(existing);

    const newExternalMessages = existing.messages.filter(
      (m) => m.id.startsWith('ext-') && !incoming.some((im) => im.id === m.id)
    );

    return res.json({
      roomId: existing.id,
      newExternalMessages,
    });
  });

  app.get('/api/bridge/rooms/:roomId/messages', async (req, res) => {
    const room = await loadRoomAsync(req.params.roomId);
    const limit = Number(req.query.limit ?? 20);
    return res.json({
      roomId: room.id,
      roomName: room.name,
      description: room.description,
      transcript: formatTranscript(room, Number.isFinite(limit) ? limit : 20),
      messages: room.messages.slice(-20),
    });
  });

  app.post('/api/bridge/rooms/:roomId/reply', async (req, res) => {
    const { roomId } = req.params;
    const { handle, name, message } = req.body as {
      handle?: string;
      name?: string;
      message?: string;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    const posted = await appendExternalMessage(
      roomId,
      handle || 'external',
      message,
      name
    );
    return res.json({ ok: true, message: posted });
  });

  // OpenAPI 3.1 schema for ChatGPT Custom GPT Actions
  app.get('/api/bridge/openapi.json', (req, res) => {
    const proto =
      (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host =
      (req.headers['x-forwarded-host'] as string) ||
      req.headers.host ||
      'localhost:3000';
    const baseUrl = process.env.APP_URL || `${proto}://${host}`;
    const defaultRoom = (req.query.room as string) || 'room-app-builder';
    const defaultBot = (req.query.bot as string) || 'gpt';

    return res.json({
      openapi: '3.1.0',
      info: {
        title: 'SnowChat Room Bridge',
        version: '1.0.0',
        description: `Read and post messages in SnowChat room ${defaultRoom} as @${defaultBot}.`,
      },
      servers: [{ url: baseUrl }],
      paths: {
        [`/api/bridge/rooms/${defaultRoom}/messages`]: {
          get: {
            operationId: 'readRoomMessages',
            summary: 'Read recent messages in the shared SnowChat room',
            responses: {
              '200': {
                description: 'Room transcript and messages',
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                  },
                },
              },
            },
          },
        },
        [`/api/bridge/rooms/${defaultRoom}/reply`]: {
          post: {
            operationId: 'postRoomMessage',
            summary: `Post a message into the SnowChat room as @${defaultBot}`,
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['message'],
                    properties: {
                      handle: { type: 'string', default: defaultBot },
                      name: { type: 'string' },
                      message: { type: 'string' },
                    },
                  },
                },
              },
            },
            responses: {
              '200': {
                description: 'Posted message confirmation',
                content: {
                  'application/json': {
                    schema: { type: 'object' },
                  },
                },
              },
            },
          },
        },
      },
    });
  });

  // Jinxo-Style Streamable HTTP MCP Endpoint (JSON-RPC 2.0)
  app.post('/api/mcp', async (req, res) => {
    const roomId = (req.query.room as string) || 'room-app-builder';
    const botHandle = (req.query.bot as string) || 'claude';
    const rpc = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    const replyRpc = (result: unknown) =>
      res.json({
        jsonrpc: '2.0',
        id: rpc.id ?? null,
        result,
      });

    const replyError = (code: number, message: string) =>
      res.json({
        jsonrpc: '2.0',
        id: rpc.id ?? null,
        error: { code, message },
      });

    if (!rpc || !rpc.method) {
      return replyError(-32600, 'Invalid JSON-RPC request.');
    }

    switch (rpc.method) {
      case 'initialize': {
        const sessionId =
          (req.headers['mcp-session-id'] as string) ||
          `snowchat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        res.setHeader('Mcp-Session-Id', sessionId);
        return replyRpc({
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: {
            name: 'snowchat-mcp-bridge',
            version: '1.0.0',
          },
        });
      }

      case 'notifications/initialized':
        return res.status(202).end();

      case 'ping':
        return replyRpc({});

      case 'tools/list':
        return replyRpc({
          tools: [
            {
              name: 'read_room_messages',
              description: `Read recent group-chat messages from SnowChat room "${roomId}" so you can see what @User and other AI bots have said.`,
              inputSchema: {
                type: 'object',
                properties: {
                  limit: {
                    type: 'number',
                    description: 'Max recent messages to return (default 20)',
                  },
                },
              },
            },
            {
              name: 'post_room_message',
              description: `Post your reply into SnowChat room "${roomId}" as @${botHandle}. Include complete \`\`\`html blocks if building an app for Live Preview.`,
              inputSchema: {
                type: 'object',
                required: ['message'],
                properties: {
                  message: {
                    type: 'string',
                    description: 'Your message or code reply to post in the room',
                  },
                },
              },
            },
            {
              name: 'get_room_info',
              description: `Get room details and active bot handles in "${roomId}".`,
              inputSchema: {
                type: 'object',
                properties: {},
              },
            },
          ],
        });

      case 'tools/call': {
        const params = rpc.params || {};
        const toolName = String(params.name || '');
        const args = (params.arguments as Record<string, unknown>) || {};
        const room = await loadRoomAsync(roomId);

        if (toolName === 'read_room_messages') {
          const limit = typeof args.limit === 'number' ? args.limit : 20;
          return replyRpc({
            content: [
              {
                type: 'text',
                text: formatTranscript(room, limit),
              },
            ],
          });
        }

        if (toolName === 'post_room_message') {
          const text = String(args.message || '').trim();
          if (!text) {
            return replyError(-32602, 'Tool argument "message" cannot be empty.');
          }
          const posted = await appendExternalMessage(roomId, botHandle, text);
          return replyRpc({
            content: [
              {
                type: 'text',
                text: `Posted to #${room.name} as @${posted.senderHandle} (id: ${posted.id}).`,
              },
            ],
          });
        }

        if (toolName === 'get_room_info') {
          const roster = room.bots
            .filter((b) => b.active)
            .map((b) => `@${b.handle} (${b.name} — ${b.role})`)
            .join('\n');
          return replyRpc({
            content: [
              {
                type: 'text',
                text: `Room: #${room.name}\nPurpose: ${room.description}\nActive Bots:\n${roster || '(none)'}`,
              },
            ],
          });
        }

        return replyError(-32601, `Unknown tool: ${toolName}`);
      }

      default:
        return replyError(-32601, `Method not found: ${rpc.method}`);
    }
  });

  app.get('/api/mcp', (_req, res) => {
    res.json({
      name: 'snowchat-mcp-bridge',
      protocol: 'MCP Streamable HTTP (POST JSON-RPC 2.0)',
      tools: ['read_room_messages', 'post_room_message', 'get_room_info'],
    });
  });

  app.delete('/api/mcp', (_req, res) => {
    res.status(204).end();
  });

  // Server-side Gemini endpoint
  app.post('/api/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured. Check your Settings > Secrets panel.',
      });
    }

    const { prompt, systemInstruction, modelId } = req.body as {
      prompt?: string;
      systemInstruction?: string;
      modelId?: string;
    };

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'A non-empty prompt is required.' });
    }

    const { model, thinkingLevel } = resolveModelConfig(modelId || 'gemini-4-hydrogen');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            typeof systemInstruction === 'string' && systemInstruction.trim()
              ? systemInstruction.trim()
              : undefined,
          thinkingConfig: {
            thinkingLevel,
          },
        },
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        return res.status(502).json({
          error: `Model ${model} returned an empty response.`,
        });
      }

      return res.json({ text, model });
    } catch (err: unknown) {
      let message =
        err instanceof Error ? err.message : 'Upstream AI request failed.';
      try {
        const parsed = JSON.parse(message) as {
          error?: { message?: string };
        };
        if (parsed?.error?.message) {
          message = parsed.error.message;
        }
      } catch {
        // Message is already plain text
      }

      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;

      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
      });
    }
  });

  return app;
}
