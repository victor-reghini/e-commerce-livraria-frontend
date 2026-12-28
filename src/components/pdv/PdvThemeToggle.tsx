'use client';

import React, { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getPdvTheme, savePdvTheme } from '@/lib/utils/pdvTheme';

export function PdvThemeToggle() {
  const [theme, setTheme] = useState(getPdvTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Modo claro' : 'Modo escuro';

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      title={`Mudar para o ${label.toLowerCase()}`}
      // Não tira o foco do campo de busca, onde o leitor de código de barras digita
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        savePdvTheme(next);
        setTheme(next);
      }}
      className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
    >
      {next === 'light' ? <Sun className="w-4 h-4 mr-1" /> : <Moon className="w-4 h-4 mr-1" />}
      {label}
    </Button>
  );
}
