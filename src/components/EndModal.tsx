import React from 'react';
import { Award, LogOut, Play, RotateCcw, Settings, Skull, Trophy, Users } from 'lucide-react';
import { CareerStats, getRankLabel, HudSnapshot } from '../game/types';

export interface MpStandingRow {
  id: string;
  name: string;
  team: number;
  kills: number;
  damage: number;
  alive: boolean;
}

interface EndModalProps {
  hud: HudSnapshot;
  career: CareerStats;
  onPlayAgain: () => void;
  onResume: () => void;
  onOpenSettings: () => void;
  mpStandings?: MpStandingRow[] | null;
  onBackToRoom?: () => void;
  onLeaveRoom?: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const EndModal: React.FC<EndModalProps> = ({
  hud,
  career,
  onPlayAgain,
  onResume,
  onOpenSettings,
  mpStandings,
  onBackToRoom,
  onLeaveRoom,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'victory' && hud.phase !== 'gameover') {
    return null;
  }

  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  if (hud.phase === 'paused') {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
        <div className="w-full max-w-sm rounded-xl bg-slate-900 border border-white/15 p-6 text-center shadow-2xl">
          <h2 className="font-display text-3xl font-bold text-white">MATCH MENU</h2>
          <p className="mt-1.5 text-sm text-slate-300">
            {hud.aliveCount} Players Alive · {hud.kills} Eliminations
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume Match</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-sm border border-amber-400/25 cursor-pointer transition-colors"
            >
              <Settings className="w-4 h-4" />
              <span>Controls &amp; Settings</span>
            </button>
            {hud.isMultiplayer && onLeaveRoom ? (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-200 font-semibold text-sm border border-rose-400/30 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Leave Online Match</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onPlayAgain}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm border border-white/10 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Match</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isVictory = hud.phase === 'victory';
  const rank = getRankLabel(career.rp);

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4">
      <div
        className={`w-full max-w-md max-h-[92vh] overflow-y-auto rounded-xl p-6 text-center shadow-2xl border ${
          isVictory ? 'bg-slate-900 border-amber-400/50' : 'bg-slate-900 border-rose-500/35'
        }`}
      >
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 border border-white/10">
          {isVictory ? (
            <Trophy className="w-7 h-7 text-amber-400" />
          ) : (
            <Skull className="w-7 h-7 text-rose-400" />
          )}
        </div>

        <h2
          className={`font-display text-4xl font-bold tracking-tight ${
            isVictory ? 'text-amber-400' : 'text-rose-400'
          }`}
        >
          {isVictory ? 'BOOYAH! VICTORY' : 'ELIMINATED'}
        </h2>

        <p className="mt-1.5 text-sm text-slate-300">
          {isVictory
            ? 'Last survivor on Bermuda Island — Champion!'
            : `Rank #${hud.placement} of ${hud.totalCount} · Eliminated by ${hud.eliminatedBy}`}
        </p>

        <div className="mt-4 flex items-center justify-between px-4 py-2.5 rounded-lg bg-slate-800/90 border border-white/10">
          <div className="flex items-center gap-2 text-xs font-bold" style={{ color: rank.color }}>
            <Award className="w-4 h-4" />
            <span>{rank.tier}</span>
            <span className="font-mono-num text-slate-300">({career.rp} RP)</span>
          </div>
          <span
            className={`font-mono-num text-sm font-extrabold ${
              hud.lastRpDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {hud.lastRpDelta >= 0 ? `+${hud.lastRpDelta} RP` : `${hud.lastRpDelta} RP`}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-left">
          <div className="rounded-lg bg-slate-800/80 p-3 border border-white/5">
            <div className="text-xs text-slate-400">Eliminations</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">{hud.kills}</div>
          </div>
          <div className="rounded-lg bg-slate-800/80 p-3 border border-white/5">
            <div className="text-xs text-slate-400">Headshots</div>
            <div className="font-mono-num text-2xl font-bold text-amber-400 mt-0.5">{hud.headshots}</div>
          </div>
          <div className="rounded-lg bg-slate-800/80 p-3 border border-white/5">
            <div className="text-xs text-slate-400">Damage Dealt</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">{hud.damageDealt}</div>
          </div>
          <div className="rounded-lg bg-slate-800/80 p-3 border border-white/5">
            <div className="text-xs text-slate-400">Survival Time</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">
              {formatTime(hud.survivalTime)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-800/80 p-3 border border-white/5 col-span-2 sm:col-span-2">
            <div className="text-xs text-slate-400">Accuracy</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">{accuracy}%</div>
          </div>
        </div>

        {hud.isMultiplayer && mpStandings && mpStandings.length > 0 && (
          <div className="mt-4 rounded-lg bg-slate-950/75 border border-white/10 p-3 text-left">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 mb-2">
              <Users className="w-3.5 h-3.5" />
              <span>MATCH STANDINGS</span>
            </div>
            <div className="space-y-1 max-h-32 overflow-y-auto text-xs">
              {mpStandings.map((row, idx) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between px-2.5 py-1 rounded bg-slate-900/90 border border-white/5"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="font-mono-num text-slate-400">#{idx + 1}</span>
                    <span className="font-bold text-white truncate">{row.name}</span>
                    {hud.teamMode === 'squad' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                        T{row.team + 1}
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num text-slate-300 shrink-0">
                    <span className="text-amber-300 font-bold">{row.kills}K</span> · {row.damage} DMG
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {hud.isMultiplayer ? (
          <div className="mt-5 flex gap-2">
            {onBackToRoom && (
              <button
                type="button"
                onClick={onBackToRoom}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-base font-bold tracking-wide cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>BACK TO ROOM</span>
              </button>
            )}
            {onLeaveRoom && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-display text-sm font-bold cursor-pointer border border-white/10"
              >
                LEAVE
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onPlayAgain}
            className="mt-6 flex items-center justify-center gap-2 w-full py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display text-lg font-bold tracking-wide cursor-pointer transition-all"
          >
            <RotateCcw className="w-5 h-5" />
            <span>PLAY AGAIN</span>
          </button>
        )}
      </div>
    </div>
  );
};
