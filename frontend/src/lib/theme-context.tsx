'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from './api';
import { useAuth } from './auth-context';

export interface ShopSettings {
  shopName: string;
  address: string;
  phone: string;
  gstin: string;
  upiId: string;
  logoUrl: string;
  invoicePrefix: string;
  defaultGstRate: number;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
}

const DEFAULT_SETTINGS: ShopSettings = {
  shopName: 'Glorry Bibbles',
  address: '',
  phone: '',
  gstin: '',
  upiId: 'glorrybibbles@okicici',
  logoUrl: '',
  invoicePrefix: 'GB-INV',
  defaultGstRate: 18,
  primaryColor: '#0F172A',
  accentColor: '#0D9488',
  backgroundColor: '#F8FAFC',
};

interface ThemeContextValue {
  shopSettings: ShopSettings;
  refreshSettings: () => Promise<void>;
  applyColors: (colors: { primaryColor?: string; accentColor?: string; backgroundColor?: string }) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  shopSettings: DEFAULT_SETTINGS,
  refreshSettings: async () => {},
  applyColors: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [shopSettings, setShopSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);

  const applyColors = useCallback(
    (colors: { primaryColor?: string; accentColor?: string; backgroundColor?: string }) => {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      if (colors.primaryColor) root.style.setProperty('--color-primary', colors.primaryColor);
      if (colors.accentColor) root.style.setProperty('--color-accent', colors.accentColor);
      if (colors.backgroundColor) root.style.setProperty('--bg-canvas', colors.backgroundColor);
    },
    [],
  );

  const refreshSettings = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<Partial<ShopSettings>>('/settings');
      const merged: ShopSettings = {
        ...DEFAULT_SETTINGS,
        ...data,
        primaryColor: data.primaryColor || DEFAULT_SETTINGS.primaryColor,
        accentColor: data.accentColor || DEFAULT_SETTINGS.accentColor,
        backgroundColor: data.backgroundColor || DEFAULT_SETTINGS.backgroundColor,
      };
      setShopSettings(merged);
      applyColors(merged);
    } catch {
      // keep defaults
    }
  }, [user, applyColors]);

  useEffect(() => {
    applyColors(DEFAULT_SETTINGS);
  }, [applyColors]);

  useEffect(() => {
    if (user) {
      refreshSettings();
    }
  }, [user, refreshSettings]);

  return (
    <ThemeContext.Provider value={{ shopSettings, refreshSettings, applyColors }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
