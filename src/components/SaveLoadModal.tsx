import React, { useState } from 'react';
import { Copy, Download, Save, Trash2, Upload, X } from 'lucide-react';
import {
  deleteBuildRecord,
  loadSavedBuilds,
  saveBuildRecord,
  validateImportedConfig,
} from '../engine/presets';
import type { EngineConfig, SavedBuildRecord } from '../engine/types';

interface SaveLoadModalProps {
  open: boolean;
  currentConfig: EngineConfig;
  onClose: () => void;
  onLoadConfig: (cfg: EngineConfig) => void;
}

export const SaveLoadModal: React.FC<SaveLoadModalProps> = ({
  open,
  currentConfig,
  onClose,
  onLoadConfig,
}) => {
  const [builds, setBuilds] = useState<SavedBuildRecord[]>(() => loadSavedBuilds());
  const [buildName, setBuildName] = useState(currentConfig.name);
  const [importJson, setImportJson] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const handleSave = (): void => {
    const updated = saveBuildRecord(buildName, currentConfig);
    setBuilds(updated);
    setFeedback('Saved build to browser storage.');
  };

  const handleDelete = (id: string): void => {
    setBuilds(deleteBuildRecord(id));
  };

  const handleCopyJson = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(currentConfig, null, 2));
      setFeedback('Copied engine build JSON to clipboard.');
    } catch {
      setFeedback('Clipboard unavailable — use Download JSON instead.');
    }
  };

  const handleDownloadJson = (): void => {
    const blob = new Blob([JSON.stringify(currentConfig, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentConfig.architecture.layout.toLowerCase()}-engine-build.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (): void => {
    try {
      const parsed = JSON.parse(importJson);
      const valid = validateImportedConfig(parsed);
      if (!valid) {
        setFeedback('Invalid engine build JSON structure.');
        return;
      }
      onLoadConfig(valid);
      onClose();
    } catch {
      setFeedback('Malformed JSON syntax.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-lg border border-[#262F3F] bg-[#12161E] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#262F3F] px-4 py-3">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-400">
            Save, Load & Export Engine Builds
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-[#1B212C] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {/* Save Current Build */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Save Current Build
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={buildName}
                onChange={(e) => setBuildName(e.target.value)}
                placeholder="My Custom Twincharged Build"
                className="h-9 flex-1 rounded border border-[#262F3F] bg-[#0B0D11] px-3 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleSave}
                className="flex items-center gap-1.5 rounded bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </div>
          </div>

          {/* Saved List */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Saved Local Builds ({builds.length})
            </div>
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded border border-[#262F3F] bg-[#0B0D11] p-2">
              {builds.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-500">
                  No saved builds yet.
                </div>
              ) : (
                builds.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded border border-[#262F3F] bg-[#1B212C]/70 px-2.5 py-1.5"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-100">{b.name}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {b.config.architecture.layout} • {b.config.induction.aspiration.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadConfig(b.config);
                          onClose();
                        }}
                        className="rounded bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b.id)}
                        className="rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* JSON Export / Import */}
          <div className="space-y-2 border-t border-[#262F3F] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                JSON Import / Export
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="flex items-center gap-1 rounded border border-[#262F3F] bg-[#1B212C] px-2.5 py-1 text-[11px] text-slate-200 hover:border-amber-500/60"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="flex items-center gap-1 rounded border border-[#262F3F] bg-[#1B212C] px-2.5 py-1 text-[11px] text-slate-200 hover:border-amber-500/60"
                >
                  <Download className="h-3 w-3" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              placeholder="Paste exported engine JSON here and click Import..."
              className="w-full rounded border border-[#262F3F] bg-[#0B0D11] p-2 font-mono text-[11px] text-slate-200 outline-none focus:border-amber-500"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-amber-300">{feedback ?? ''}</span>
              <button
                type="button"
                onClick={handleImport}
                disabled={!importJson.trim()}
                className="flex items-center gap-1.5 rounded bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import JSON</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
