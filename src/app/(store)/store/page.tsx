'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/api/client';
import { formatCurrencyBRL } from '@/lib/utils/formatters';
import type { Product } from '@/types/catalog';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sparkles,
  BookOpen,
  ShoppingBag,
  ArrowRight,
  Search,
  FileText,
  Paperclip,
  RefreshCw,
} from 'lucide-react';

export default function StoreHomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchStoreProducts = async (query = '') => {
    setIsLoading(true);
    try {
      const response = await apiClient.get<Product[]>('/api/v1/store/products', {
        params: { query, page: 0, size: 24 },
      });
      setProducts(Array.isArray(response.data) ? response.data : []);
    } catch {
      setProducts([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStoreProducts('');
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchStoreProducts(searchQuery.trim());
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-primary to-primary/80 text-primary-foreground p-8 sm:p-12 shadow-lg flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-3 max-w-xl text-center md:text-left">
          <Badge variant="secondary" className="text-xs bg-white/20 text-white hover:bg-white/30">
            <Sparkles className="w-3 h-3 mr-1" />
            Acervo Livraria EDUEM
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Livros físicos, edições digitais e pesquisas acadêmicas
          </h1>
          <p className="text-sm opacity-90">
            Obras publicadas com envio nacional e e-books disponíveis para download imediato.
          </p>
        </div>
        <div className="p-6 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 flex flex-col items-center">
          <BookOpen className="w-16 h-16 mb-2" />
          <span className="text-xs font-semibold uppercase tracking-wider">Catálogo Ativo</span>
        </div>
      </div>

      {/* Featured Books Grid */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Catálogo de Publicações
            </h2>
            <p className="text-xs text-muted-foreground">
              Capas, e-books e prévias PDF integrados em tempo real ao MinIO/S3
            </p>
          </div>
          <div className="flex items-center gap-2">
            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar título..."
                  className="pl-9 h-9 w-52 sm:w-64 text-xs"
                />
              </div>
              <Button type="submit" size="sm" variant="secondary" className="h-9 text-xs">
                Buscar
              </Button>
            </form>
            <Link href="/admin/catalog">
              <Button variant="ghost" size="sm" className="text-xs">
                Admin <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 text-center text-muted-foreground text-sm">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
            Carregando livros...
          </div>
        ) : products.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm border border-dashed border-border rounded-xl">
            Nenhum livro encontrado para a pesquisa atual.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((book) => {
              const primarySku = book.skus?.[0];
              const coverUrl = book.coverUrl || primarySku?.coverUrl;
              const authorNames =
                (book.authors || [])
                  .map((a) => a.authorName || a.name)
                  .filter(Boolean)
                  .join(', ') || 'EDUEM';
              const effectivePrice =
                primarySku?.promotionalPrice && primarySku.promotionalPrice > 0
                  ? primarySku.promotionalPrice
                  : primarySku?.price || 0;
              const isEbook = Boolean(primarySku?.isEbook || primarySku?.ebookMetadata);
              const previewAttachment = primarySku?.attachments?.find(
                (att) => att.kind === 'PREVIEW_PDF' && att.url
              );

              return (
                <Card key={book.id} className="overflow-hidden hover:shadow-md transition-shadow flex flex-col">
                  <div className="h-56 bg-muted flex items-center justify-center text-muted-foreground border-b border-border overflow-hidden">
                    {coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={coverUrl}
                        alt={book.title}
                        className="w-full h-full object-contain p-2 bg-white dark:bg-zinc-900"
                        loading="lazy"
                      />
                    ) : (
                      <BookOpen className="w-12 h-12 opacity-40" />
                    )}
                  </div>
                  <CardHeader className="p-4 pb-2 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Badge variant={isEbook ? 'secondary' : 'outline'} className="text-[10px]">
                        {isEbook
                          ? `E-book ${primarySku?.ebookMetadata?.fileFormat || 'Digital'}`
                          : primarySku?.bindingType || 'BROCHURA'}
                      </Badge>
                      {book.categoryName && (
                        <span className="text-[11px] text-muted-foreground truncate max-w-[120px]">
                          {book.categoryName}
                        </span>
                      )}
                    </div>
                    <CardTitle className="text-sm line-clamp-2 leading-snug" title={book.title}>
                      {book.title}
                    </CardTitle>
                    <CardDescription className="text-xs line-clamp-1">{authorNames}</CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 pt-2 flex items-center justify-between gap-2 border-t border-border mt-auto">
                    <div className="flex flex-col">
                      <span className="font-bold text-foreground text-base">
                        {effectivePrice > 0 ? formatCurrencyBRL(effectivePrice) : 'Gratuito'}
                      </span>
                      {previewAttachment?.url && (
                        <a
                          href={previewAttachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <Paperclip className="w-3 h-3" />
                          Ver sumário PDF
                        </a>
                      )}
                    </div>
                    <Button size="sm" variant="default" className="text-xs h-8 shrink-0">
                      {isEbook ? (
                        <>
                          <FileText className="w-3.5 h-3.5 mr-1" />
                          E-book
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-3.5 h-3.5 mr-1" />
                          Detalhes
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
