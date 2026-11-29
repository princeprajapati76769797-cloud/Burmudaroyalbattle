import {
  ClientToServerMsg,
  MpGameMode,
  MpHeroId,
  PublicRoomSummary,
  RoomChatMsg,
  RoomStatePayload,
  ServerToClientMsg,
  TeamMode,
} from './multiplayerTypes';

export type ServerEventHandler = (msg: ServerToClientMsg) => void;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private connected = false;
  private reconnectTimer = 0;
  private pingTimer = 0;
  private lastPingMs = 0;
  private destroyed = false;
  private queue: string[] = [];
  private listeners = new Set<ServerEventHandler>();

  public room: RoomStatePayload | null = null;
  public chatMessages: RoomChatMsg[] = [];
  public onStatusChange?: (connected: boolean, pingMs: number) => void;
  public onRoomChange?: (room: RoomStatePayload | null) => void;
  public onChatUpdate?: (msgs: RoomChatMsg[]) => void;
  public onError?: (err: string) => void;

  public connect(): void {
    if (this.destroyed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.onStatusChange?.(true, this.lastPingMs);
      while (this.queue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const raw = this.queue.shift();
        if (raw) ws.send(raw);
      }
      clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ping', t: Date.now() });
      }, 4000);
    };

    ws.onmessage = (ev) => {
      let msg: ServerToClientMsg;
      try {
        msg = JSON.parse(String(ev.data)) as ServerToClientMsg;
      } catch {
        return;
      }

      if (msg.type === 'pong') {
        this.lastPingMs = Math.max(1, Date.now() - msg.t);
        this.onStatusChange?.(this.connected, this.lastPingMs);
        return;
      }

      if (msg.type === 'room:state') {
        this.room = msg.room;
        this.onRoomChange?.(msg.room);
      } else if (msg.type === 'room:left') {
        this.room = null;
        this.chatMessages = [];
        this.onRoomChange?.(null);
        this.onChatUpdate?.([]);
      } else if (msg.type === 'room:error') {
        this.onError?.(msg.message);
      } else if (msg.type === 'room:chat_msg') {
        this.chatMessages = [...this.chatMessages.slice(-24), msg.msg];
        this.onChatUpdate?.(this.chatMessages);
      }

      for (const listener of this.listeners) {
        listener(msg);
      }
    };

    ws.onclose = () => {
      this.connected = false;
      clearInterval(this.pingTimer);
      this.onStatusChange?.(false, this.lastPingMs);
      if (!this.destroyed) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  public addListener(fn: ServerEventHandler): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public send(msg: ClientToServerMsg): void {
    const raw = JSON.stringify(msg);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw);
    } else {
      if (this.queue.length < 30) this.queue.push(raw);
      this.connect();
    }
  }

  public createRoom(
    name: string,
    heroId: MpHeroId,
    mode: MpGameMode,
    teamMode: TeamMode,
    fillBots: boolean,
    isPublic: boolean
  ): void {
    this.chatMessages = [];
    this.onChatUpdate?.([]);
    this.send({ type: 'room:create', name, heroId, mode, teamMode, fillBots, isPublic });
  }

  public joinRoom(code: string, name: string, heroId: MpHeroId): void {
    this.chatMessages = [];
    this.onChatUpdate?.([]);
    this.send({ type: 'room:join', code: code.trim().toUpperCase(), name, heroId });
  }

  public quickJoin(name: string, heroId: MpHeroId, mode: MpGameMode): void {
    this.chatMessages = [];
    this.onChatUpdate?.([]);
    this.send({ type: 'room:quickjoin', name, heroId, mode });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
    this.room = null;
    this.chatMessages = [];
    this.onRoomChange?.(null);
    this.onChatUpdate?.([]);
  }

  public async fetchPublicRooms(): Promise<PublicRoomSummary[]> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: PublicRoomSummary[] };
      return Array.isArray(data.rooms) ? data.rooms : [];
    } catch {
      return [];
    }
  }

  public dispose(): void {
    this.destroyed = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    this.ws?.close();
    this.ws = null;
  }
}
