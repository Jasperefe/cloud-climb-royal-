import { RoomParticipant, SKINS } from './types';

export interface PlayerSyncPacket {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  dashTimer: number;
}

export interface NetworkCallbacks {
  onRosterChange?: (participants: RoomParticipant[], roomCode: string | null) => void;
  onRemoteState?: (packet: PlayerSyncPacket) => void;
  onElimination?: (playerId: string, placement: number) => void;
  onBump?: (attackerId: string, targetId: string, ix: number, iy: number, iz: number) => void;
  onMatchStart?: (roomCode: string) => void;
}

const BOT_NAMES = [
  'CloudDash', 'SunnyPip', 'Nimbus99', 'BreezeBot', 'SkyNova',
  'MochiHop', 'ZephyrX', 'CometKid', 'PuffStar', 'AeroMint',
  'VeloCloud', 'JollyJump', 'PeakChaser', 'SolarPop', 'HaloWing',
  'DriftFox', 'GlowStep', 'TurboPuff', 'LumaLeap', 'Cirrus7',
];

const ROOM_WORDS = ['CLIMB', 'CLOUD', 'CROWN', 'SKIES', 'SUNNY', 'DRIFT', 'PEAKS', 'JUMPS'];

/**
 * Modular NetworkManager
 * ----------------------
 * Designed with clean hooks (`createRoom`, `joinRoom`, `syncPlayerState`,
 * `broadcastElimination`, `broadcastBump`, `leaveRoom`) so a real-time
 * multiplayer SDK (Playroom Kit, Photon, Socket.io, Colyseus) can be plugged
 * straight into these methods after export.
 *
 * Currently simulates multi-player rooms via browser BroadcastChannel (for
 * same-origin multi-tab play) + automatic named bot fill to 15 climbers.
 */
export class NetworkManager {
  public readonly localPlayerId: string;
  public roomCode: string | null = null;
  public isHost = false;
  public participants: RoomParticipant[] = [];

  private channel: BroadcastChannel | null = null;
  private callbacks: NetworkCallbacks = {};
  private lastSyncTime = 0;

  constructor() {
    this.localPlayerId = 'p_' + Math.random().toString(36).slice(2, 9);
  }

  public setCallbacks(cb: NetworkCallbacks): void {
    this.callbacks = cb;
  }

  /**
   * Generates a 5-character Room Code and initializes a 15-climber lobby.
   */
  public createRoom(hostName: string, skinId: number): string {
    this.leaveRoom();
    const useWord = Math.random() < 0.55;
    let code = '';
    if (useWord) {
      code = ROOM_WORDS[Math.floor(Math.random() * ROOM_WORDS.length)];
    } else {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      for (let i = 0; i < 5; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
    }

    this.roomCode = code;
    this.isHost = true;
    this.openChannel(code);
    this.populateLobby(hostName, skinId, code);
    this.callbacks.onRosterChange?.(this.participants, this.roomCode);
    return code;
  }

  /**
   * Joins an existing 5-character Room Code (or creates a simulated lobby for it).
   */
  public joinRoom(codeInput: string, playerName: string, skinId: number): string {
    this.leaveRoom();
    const cleaned = codeInput.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    const code = cleaned.length === 5 ? cleaned : 'CLIMB';

    this.roomCode = code;
    this.isHost = false;
    this.openChannel(code);
    this.populateLobby(playerName, skinId, code);
    this.postChannel({
      type: 'join',
      player: { id: this.localPlayerId, name: playerName, skinId },
    });
    this.callbacks.onRosterChange?.(this.participants, this.roomCode);
    return code;
  }

  /**
   * Instant 15-climber Quick Play room with zero wait time.
   */
  public quickPlay(playerName: string, skinId: number): string {
    const code = this.createRoom(playerName, skinId);
    this.startMatch();
    return code;
  }

  /**
   * Host triggers match start across the room channel.
   */
  public startMatch(): void {
    if (!this.roomCode) return;
    this.postChannel({ type: 'start', roomCode: this.roomCode });
    this.callbacks.onMatchStart?.(this.roomCode);
  }

  /**
   * Broadcasts local player's position, velocity, and action state (throttled ~20Hz).
   */
  public syncPlayerState(packet: PlayerSyncPacket, nowMs = performance.now()): void {
    if (!this.channel || !this.roomCode) return;
    if (nowMs - this.lastSyncTime < 50) return;
    this.lastSyncTime = nowMs;
    this.postChannel({ type: 'state', packet });
  }

  /**
   * Broadcasts a climber's elimination and final placement (#1–#15).
   */
  public broadcastElimination(playerId: string, placement: number): void {
    this.postChannel({ type: 'elimination', playerId, placement });
    this.callbacks.onElimination?.(playerId, placement);
  }

  /**
   * Broadcasts a Dash / Bump shove event between two climbers.
   */
  public broadcastBump(
    attackerId: string,
    targetId: string,
    ix: number,
    iy: number,
    iz: number,
  ): void {
    this.postChannel({ type: 'bump', attackerId, targetId, ix, iy, iz });
    this.callbacks.onBump?.(attackerId, targetId, ix, iy, iz);
  }

  public leaveRoom(): void {
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // ignore
      }
      this.channel = null;
    }
    this.roomCode = null;
    this.isHost = false;
    this.participants = [];
  }

  private openChannel(code: string): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel(`cloud_climb_royale_${code}`);
      this.channel.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'state' && msg.packet && msg.packet.id !== this.localPlayerId) {
          this.callbacks.onRemoteState?.(msg.packet);
        } else if (msg.type === 'elimination' && msg.playerId !== this.localPlayerId) {
          this.callbacks.onElimination?.(msg.playerId, msg.placement);
        } else if (msg.type === 'bump' && msg.attackerId !== this.localPlayerId) {
          this.callbacks.onBump?.(msg.attackerId, msg.targetId, msg.ix, msg.iy, msg.iz);
        } else if (msg.type === 'start' && this.roomCode) {
          this.callbacks.onMatchStart?.(this.roomCode);
        }
      };
    } catch {
      this.channel = null;
    }
  }

  private postChannel(payload: Record<string, unknown>): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage(payload);
    } catch {
      // ignore closed channel
    }
  }

  private populateLobby(playerName: string, skinId: number, seedStr: string): void {
    let seed = 0;
    for (let i = 0; i < seedStr.length; i++) {
      seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
    }
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const pool = [...BOT_NAMES];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const list: RoomParticipant[] = [
      {
        id: this.localPlayerId,
        name: playerName || 'SkyHopper',
        skinId,
        isBot: false,
        isLocal: true,
      },
    ];

    for (let i = 0; i < 14; i++) {
      list.push({
        id: `bot_${i + 1}`,
        name: pool[i % pool.length],
        skinId: Math.floor(rand() * SKINS.length),
        isBot: true,
        isLocal: false,
      });
    }

    this.participants = list;
  }
}
