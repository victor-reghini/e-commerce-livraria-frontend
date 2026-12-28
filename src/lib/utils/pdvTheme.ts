/** Tema do PDV: escuro por padrão; a escolha fica guardada no aparelho. */
export type PdvTheme = 'dark' | 'light';

const PDV_THEME_KEY = 'ecommerce_pdv_theme';

/**
 * Roda no <head>, antes de a página ser desenhada, para o PDV já abrir no tema certo.
 * Só vale para /pdv: o painel e a loja continuam sempre no modo claro.
 */
export const PDV_THEME_SCRIPT = `if(/^\\/pdv(\\/|$)/.test(location.pathname)){var t;try{t=localStorage.getItem('${PDV_THEME_KEY}')}catch(e){}if(t!=='light')document.documentElement.classList.add('dark')}`;

export function getPdvTheme(): PdvTheme {
  try {
    return localStorage.getItem(PDV_THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyPdvTheme(theme: PdvTheme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function savePdvTheme(theme: PdvTheme): void {
  applyPdvTheme(theme);
  try {
    localStorage.setItem(PDV_THEME_KEY, theme);
  } catch {
    // Sem acesso ao armazenamento: a troca vale até fechar a página
  }
}
