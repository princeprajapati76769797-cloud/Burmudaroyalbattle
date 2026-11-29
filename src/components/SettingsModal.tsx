import React, { useState } from 'react';
import {
  Crosshair,
  Gamepad2,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
  Sliders,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ControlScheme,
  DEFAULT_SETTINGS,
  GameSettings,
  GraphicsQuality,
} from '../game/types';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  muted: boolean;
  isFullscreen: boolean;
  onChangeSettings: (next: GameSettings) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

type SettingsTab = 'sensitivity' | 'controls' | 'graphics' | 'keybinds';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  muted,
  isFullscreen,
  onChangeSettings,
  onToggleMute,
  onToggleFullscreen,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('sensitivity');

  if (!open) return null;

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChangeSettings({ ...settings, [key]: value });
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'sensitivity', label: 'Sensitivity', icon: <Crosshair className="w-4 h-4" /> },
    { id: 'controls', label: 'Controls', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'graphics', label: 'Display & FPS', icon: <Monitor className="w-4 h-4" /> },
    { id: 'keybinds', label: 'All Controls', icon: <Sliders className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6 pointer-events-auto">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-slate-900 border border-amber-400/35 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950/90 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-amber-400">
              GAME SETTINGS
            </h2>
            <p className="text-xs text-slate-400">
              Customize sensitivity, controls, fullscreen &amp; 60 FPS graphics
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-950/60 border-b border-white/10 overflow-x-auto">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'sensitivity' && (
            <>
              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 space-y-4">
                <div>
                  <div className="flex justify-between text-sm font-semibold mb-1.5">
                    <span className="text-slate-100">General Camera Sensitivity</span>
                    <span className="font-mono-num text-amber-400">
                      {Math.round(settings.generalSensitivity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.0}
                    step={0.05}
                    value={settings.generalSensitivity}
                    onChange={(e) => update('generalSensitivity', parseFloat(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-sm font-semibold mb-1.5">
                    <span className="text-slate-100">Scope / ADS Sensitivity</span>
                    <span className="font-mono-num text-sky-400">
                      {Math.round(settings.scopeSensitivity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.0}
                    step={0.05}
                    value={settings.scopeSensitivity}
                    onChange={(e) => update('scopeSensitivity', parseFloat(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => update('aimAssist', !settings.aimAssist)}
                  className={`flex items-center justify-between p-4 rounded-xl border text-left cursor-pointer transition-colors ${
                    settings.aimAssist
                      ? 'bg-amber-500/15 border-amber-400/60'
                      : 'bg-slate-800/60 border-white/10'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-white">Drag-Headshot Aim Assist</div>
                    <div className="text-xs text-slate-400">
                      {settings.aimAssist ? 'Default (Drag-Up Headshot ON)' : 'Full Control (Manual)'}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded text-xs font-bold ${
                      settings.aimAssist ? 'bg-amber-500 text-slate-950' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.aimAssist ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => update('invertY', !settings.invertY)}
                  className={`flex items-center justify-between p-4 rounded-xl border text-left cursor-pointer transition-colors ${
                    settings.invertY
                      ? 'bg-sky-500/15 border-sky-400/60'
                      : 'bg-slate-800/60 border-white/10'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-white">Invert Look Y-Axis</div>
                    <div className="text-xs text-slate-400">Flip vertical camera pitch</div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded text-xs font-bold ${
                      settings.invertY ? 'bg-sky-400 text-slate-950' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.invertY ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </>
          )}

          {tab === 'controls' && (
            <>
              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 space-y-3">
                <div className="text-sm font-bold text-white">Control Input Mode</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Auto Detect' },
                      { id: 'touch', label: 'Touch HUD ON' },
                      { id: 'keyboard', label: 'PC Mouse/Key' },
                    ] as Array<{ id: ControlScheme; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update('controlScheme', opt.id)}
                      className={`py-2.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                        settings.controlScheme === opt.id
                          ? 'bg-amber-500 border-amber-300 text-slate-950'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4">
                <div className="flex justify-between text-sm font-semibold mb-1.5">
                  <span className="text-slate-100">Touch Button &amp; Joystick Scale</span>
                  <span className="font-mono-num text-amber-400">
                    {Math.round(settings.buttonScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.3}
                  step={0.05}
                  value={settings.buttonScale}
                  onChange={(e) => update('buttonScale', parseFloat(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-white">Auto-Loot Pickup</div>
                  <div className="text-xs text-slate-400">
                    Automatically grab nearby guns, coins, scopes &amp; mushrooms while moving
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => update('autoLoot', !settings.autoLoot)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 transition-colors ${
                    settings.autoLoot ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {settings.autoLoot ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-white">Full Screen Mode</div>
                  <div className="text-xs text-slate-400">
                    Expand the game edge-to-edge across your entire screen
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer shrink-0 transition-colors"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  <span>{isFullscreen ? 'Exit Fullscreen' : 'Go Fullscreen'}</span>
                </button>
              </div>
            </>
          )}

          {tab === 'graphics' && (
            <>
              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 space-y-3">
                <div>
                  <div className="text-sm font-bold text-white">Graphics Smoothness Preset</div>
                  <div className="text-xs text-slate-400">
                    Smooth maximizes 60 FPS frame rate on mobile &amp; laptops
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'smooth', label: 'Smooth (60 FPS)' },
                      { id: 'standard', label: 'Standard' },
                      { id: 'ultra', label: 'Ultra HD' },
                    ] as Array<{ id: GraphicsQuality; label: string }>
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => update('graphicsQuality', q.id)}
                      className={`py-2.5 px-2 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                        settings.graphicsQuality === q.id
                          ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                          : 'bg-slate-900 border-white/10 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => update('shadowsEnabled', !settings.shadowsEnabled)}
                className={`w-full flex items-center justify-between p-4 rounded-xl border text-left cursor-pointer transition-colors ${
                  settings.shadowsEnabled && settings.graphicsQuality !== 'smooth'
                    ? 'bg-emerald-500/15 border-emerald-400/50'
                    : 'bg-slate-800/60 border-white/10'
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-white">Real-Time Sunlight Shadows</div>
                  <div className="text-xs text-slate-400">
                    {settings.graphicsQuality === 'smooth'
                      ? 'Automatically disabled in Smooth FPS mode'
                      : 'Soft shadows on Clock Tower, trees & characters'}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded text-xs font-bold ${
                    settings.shadowsEnabled && settings.graphicsQuality !== 'smooth'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {settings.shadowsEnabled && settings.graphicsQuality !== 'smooth' ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Sound Effects Volume</span>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-900 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{muted ? 'Muted' : `${Math.round(settings.masterVolume * 100)}%`}</span>
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => update('masterVolume', parseFloat(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </>
          )}

          {tab === 'keybinds' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 space-y-2">
                <div className="text-sm font-bold text-amber-400 mb-2">Keyboard &amp; Mouse</div>
                {[
                  ['W A S D / Arrows', 'Move / Steer Parachute'],
                  ['Shift', 'Sprint Faster'],
                  ['Mouse / Left Click', 'Aim & Fire (Drag up = Headshot)'],
                  ['Right Click / V', 'Scope / ADS Zoom'],
                  ['Space', 'Jump / Drop / Open Chute'],
                  ['C', 'Crouch / Stand'],
                  ['F', 'Hold to Revive Teammate'],
                  ['R', 'Reload Magazine'],
                  ['E', 'Activate Hero Skill'],
                  ['X', 'Use Inhaler (+30 HP / +35 EP)'],
                  ['H', 'Use Medkit (+75 HP)'],
                  ['G / Q', 'Deploy Gloo Wall (10s)'],
                  ['T', 'Throw Frag Grenade'],
                  ['B', 'Open Vending Shop (near Kiosk)'],
                  ['1 / 2 / 3 / 4', 'M4A1 / MP40 / M1887 / AWM'],
                  ['5 / 6 / 7', 'Equip Scope / Supp / Ext Mag'],
                  ['P / Esc', 'Pause Match'],
                ].map(([key, action]) => (
                  <div key={key} className="flex items-center justify-between py-1 border-b border-white/5 last:border-0">
                    <span className="font-mono-num font-bold text-slate-200">{key}</span>
                    <span className="text-slate-400 text-right">{action}</span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-slate-800/60 border border-white/10 p-4 space-y-2">
                <div className="text-sm font-bold text-sky-400 mb-2">Mobile Touch Controls</div>
                {[
                  ['Left Joystick', 'Move & Auto-Sprint at Edge'],
                  ['Right Screen Swipe', '360° Smooth Look & Drag-Headshot'],
                  ['Red FIRE Button', 'Shoot / Dive Faster in Air'],
                  ['Hero Skill Icon', 'Alok / Chrono / Skyler / Kelly'],
                  ['Revive Button', 'Tap & Hold near Knocked Ally'],
                  ['Inhaler Icon', 'Instant +30 HP / +35 EP on Move'],
                  ['Scope Focus Icon', 'ADS Zoom / Sniper Scope'],
                  ['Ice Snowflake Icon', 'Spawn Curved Gloo Shield'],
                  ['Frag Grenade Icon', 'Throw Explosive Grenade'],
                  ['Heart Medkit Icon', 'Heal +75 HP'],
                  ['SHOP Button', 'Buy AWM / Lv.3 Vest near Kiosks'],
                ].map(([btn, desc]) => (
                  <div key={btn} className="flex items-center justify-between py-1 border-b border-white/5 last:border-0">
                    <span className="font-semibold text-slate-200">{btn}</span>
                    <span className="text-slate-400 text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950/90 border-t border-white/10">
          <button
            type="button"
            onClick={() => onChangeSettings({ ...DEFAULT_SETTINGS })}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-sm font-bold tracking-wide cursor-pointer transition-colors"
          >
            APPLY &amp; CLOSE
          </button>
        </div>
      </div>
    </div>
  );
};
