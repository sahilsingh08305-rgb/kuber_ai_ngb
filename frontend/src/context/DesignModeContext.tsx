import React, { createContext, useContext, useState, useEffect } from 'react';

interface DesignModeContextType {
  isDesignMode: boolean;
  toggleDesignMode: () => void;
  setDesignMode: (value: boolean) => void;
}

const DesignModeContext = createContext<DesignModeContextType | undefined>(undefined);

export const DesignModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Check local storage or query param
  const [isDesignMode, setIsDesignModeState] = useState<boolean>(() => {
    const saved = localStorage.getItem('kuber_design_preview_mode');
    return saved !== null ? saved === 'true' : false; // Default to real backend mode
  });

  const setDesignMode = (value: boolean) => {
    setIsDesignModeState(value);
    localStorage.setItem('kuber_design_preview_mode', String(value));
  };

  const toggleDesignMode = () => {
    setDesignMode(!isDesignMode);
  };

  useEffect(() => {
    // Also support ?preview=true in URL for immediate design inspection
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === 'true') {
      setDesignMode(true);
    }
  }, []);

  return (
    <DesignModeContext.Provider value={{ isDesignMode, toggleDesignMode, setDesignMode }}>
      {children}
    </DesignModeContext.Provider>
  );
};

export function useDesignMode() {
  const context = useContext(DesignModeContext);
  if (!context) {
    throw new Error('useDesignMode must be used within a DesignModeProvider');
  }
  return context;
}

