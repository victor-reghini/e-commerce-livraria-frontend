import { useCallback, useEffect, useRef, useState } from 'react';

/** Repete o valor depois que ele para de mudar, para não consultar a cada tecla. */
export function useDebounced<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * Lista paginada no servidor. `load` recebe a página a partir de zero e deve vir de um useCallback com os filtros:
 * quando ele muda, a lista volta para a primeira página.
 */
export function useServerPage<R extends { totalItems: number }>(
  load: (page: number, size: number) => Promise<R>,
  defaultPageSize = 20
) {
  const [position, setPosition] = useState({ load, page: 1 });
  const [pageSize, setSize] = useState(defaultPageSize);
  const [data, setData] = useState<R | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [isLoading, setIsLoading] = useState(true);
  const page = position.load === load ? position.page : 1;

  // Uma ação que termina depois de a pessoa mudar de página recarrega a página que está na tela
  const current = useRef({ load, page, pageSize });
  current.current = { load, page, pageSize };
  const lastRequest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++lastRequest.current;
    const wanted = current.current;
    setIsLoading(true);
    try {
      const result = await wanted.load(wanted.page - 1, wanted.pageSize);
      if (request !== lastRequest.current) return;
      const lastPage = Math.max(1, Math.ceil(result.totalItems / wanted.pageSize));
      if (wanted.page > lastPage) {
        setPosition({ load: wanted.load, page: lastPage });
        return;
      }
      setData(result);
      setError(null);
    } catch (err) {
      if (request !== lastRequest.current) return;
      setData(null);
      setError(err);
    } finally {
      if (request === lastRequest.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload, load, page, pageSize]);

  const totalItems = data?.totalItems ?? 0;
  return {
    data,
    /** Erro da última consulta, ou null. Com erro, `data` é null: nada na tela deve parecer vazio ou zero. */
    error,
    isLoading,
    reload,
    pagination: {
      page,
      totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
      totalItems,
      pageSize,
      onPageChange: (next: number) => setPosition({ load, page: Math.max(1, next) }),
      onPageSizeChange: (next: number) => {
        setSize(next);
        setPosition({ load, page: 1 });
      },
    },
  };
}
