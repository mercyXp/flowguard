import { kvs } from '@forge/kvs';
import type { FlowGuardSettings } from '../types/domain.js';
import { DEFAULT_SETTINGS, validateSettings } from '../types/validation.js';

const SETTINGS_KEY = 'flowguard:settings:v1';

// In-memory fallback used only during local unit/dev execution outside Forge runtime.
let localFallbackSettings: FlowGuardSettings = { ...DEFAULT_SETTINGS };

export interface SettingsStore {
  getSettings(): Promise<{ settings: FlowGuardSettings; storageMode: 'forge-kvs' | 'memory-fallback' }>;
  saveSettings(input: unknown): Promise<{
    saved: boolean;
    settings: FlowGuardSettings;
    errors: string[];
    storageMode: 'forge-kvs' | 'memory-fallback';
  }>;
}

export class ForgeSettingsStore implements SettingsStore {
  async getSettings(): Promise<{
    settings: FlowGuardSettings;
    storageMode: 'forge-kvs' | 'memory-fallback';
  }> {
    try {
      const stored = await kvs.get<FlowGuardSettings>(SETTINGS_KEY);
      if (!stored) {
        return { settings: { ...DEFAULT_SETTINGS }, storageMode: 'forge-kvs' };
      }
      const validated = validateSettings(stored);
      return { settings: validated.settings, storageMode: 'forge-kvs' };
    } catch {
      return { settings: { ...localFallbackSettings }, storageMode: 'memory-fallback' };
    }
  }

  async saveSettings(input: unknown): Promise<{
    saved: boolean;
    settings: FlowGuardSettings;
    errors: string[];
    storageMode: 'forge-kvs' | 'memory-fallback';
  }> {
    const validated = validateSettings(input);
    if (!validated.valid) {
      const current = await this.getSettings();
      return {
        saved: false,
        settings: current.settings,
        errors: validated.errors,
        storageMode: current.storageMode,
      };
    }

    try {
      await kvs.set(SETTINGS_KEY, validated.settings);
      localFallbackSettings = { ...validated.settings };
      return {
        saved: true,
        settings: validated.settings,
        errors: [],
        storageMode: 'forge-kvs',
      };
    } catch {
      localFallbackSettings = { ...validated.settings };
      return {
        saved: true,
        settings: validated.settings,
        errors: [],
        storageMode: 'memory-fallback',
      };
    }
  }
}

export const settingsStore = new ForgeSettingsStore();
