'use client';

import React, { useEffect, useRef, useState } from 'react';
import { settingsApi } from '@/lib/api/settings';
import { generateUUID } from '@/lib/utils/formatters';
import type { StoreBanner } from '@/types/settings';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ListCardsSkeleton } from '@/components/ui/skeleton';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';

const EMPTY_BANNER = (): StoreBanner => ({
  id: generateUUID(),
  title: '',
  subtitle: '',
  badgeText: '',
  ctaLabel: '',
  ctaHref: '',
  imageUrl: '',
  backgroundColor: '#1d4ed8',
  textColor: '#ffffff',
  active: true,
  displayOrder: 0,
  startsAt: '',
  endsAt: '',
});

function hasBannerTextContent(banner: StoreBanner): boolean {
  return Boolean(
    banner.title?.trim() ||
      banner.subtitle?.trim() ||
      banner.badgeText?.trim() ||
      banner.ctaLabel?.trim()
  );
}

function getBannerDisplayName(banner: StoreBanner, index?: number): string {
  const title = banner.title?.trim();
  if (title) return title;
  if (banner.imageUrl) {
    return index !== undefined ? `Banner #${index + 1} (somente imagem)` : 'Banner (somente imagem)';
  }
  return 'Banner sem título';
}

const QUICK_ROUTES = [
  { label: 'Todo o Catálogo', href: '/store' },
  { label: 'Ofertas & Promoções', href: '/store?tab=PROMOS' },
  { label: 'E-books Digitais', href: '/store?tab=EBOOKS' },
];

export default function BannersAdminPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [banners, setBanners] = useState<StoreBanner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [modalBanner, setModalBanner] = useState<StoreBanner | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isEditingExisting, setIsEditingExisting] = useState(false);

  const loadBanners = async () => {
    setIsLoading(true);
    try {
      const tenant = await settingsApi.getCurrentTenant();
      const raw = Array.isArray(tenant.settings?.banners) ? tenant.settings.banners : [];
      const sorted = [...raw].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
      setBanners(sorted);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível carregar os banners da loja.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBanners();
  }, []);

  const persistBanners = async (nextList: StoreBanner[], successMessage: string) => {
    setIsSaving(true);
    setFeedback(null);
    const normalized = nextList.map((b, idx) => ({ ...b, displayOrder: idx }));
    try {
      await settingsApi.updateCurrentTenant({
        settings: { banners: normalized },
      });
      setBanners(normalized);
      setFeedback({ type: 'success', text: successMessage });
    } catch {
      setFeedback({ type: 'error', text: 'Erro ao salvar banners da loja.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadBannerImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !modalBanner) return;
    setUploadingImg(true);
    setFeedback(null);
    setModalError(null);
    try {
      const uploaded = await settingsApi.uploadAssetFile('banners', file);
      setModalBanner({ ...modalBanner, imageUrl: uploaded.publicUrl });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha no upload da imagem do banner.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalBanner) return;

    const hasTitle = Boolean(modalBanner.title?.trim());
    const hasImage = Boolean(modalBanner.imageUrl?.trim());
    if (!hasTitle && !hasImage) {
      setModalError('Envie uma imagem ou informe um título para salvar o banner.');
      return;
    }

    setModalError(null);
    const cleanBanner: StoreBanner = {
      ...modalBanner,
      title: modalBanner.title?.trim() || '',
      subtitle: modalBanner.subtitle?.trim() || '',
      badgeText: modalBanner.badgeText?.trim() || '',
      ctaLabel: modalBanner.ctaLabel?.trim() || '',
      ctaHref: modalBanner.ctaHref?.trim() || '',
    };

    const nextList = isEditingExisting
      ? banners.map((b) => (b.id === cleanBanner.id ? cleanBanner : b))
      : [...banners, { ...cleanBanner, displayOrder: banners.length }];

    await persistBanners(
      nextList,
      isEditingExisting ? 'Banner atualizado com sucesso.' : 'Novo banner adicionado à loja.'
    );
    setModalBanner(null);
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= banners.length) return;
    const copy = [...banners];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    await persistBanners(copy, 'Ordem de exibição dos banners atualizada.');
  };

  const handleToggleActive = async (banner: StoreBanner) => {
    const nextList = banners.map((b) => (b.id === banner.id ? { ...b, active: !b.active } : b));
    await persistBanners(
      nextList,
      `Banner "${getBannerDisplayName(banner)}" ${!banner.active ? 'ativado' : 'ocultado'} na loja.`
    );
  };

  const handleDelete = async (banner: StoreBanner) => {
    const nextList = banners.filter((b) => b.id !== banner.id);
    await persistBanners(nextList, `Banner "${getBannerDisplayName(banner)}" removido.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ImageIcon className="w-7 h-7 text-primary" />
            Banners da Loja
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gerencie o carrossel de destaque exibido na página inicial do e-commerce (/store)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={loadBanners}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setIsEditingExisting(false);
              setModalError(null);
              setModalBanner({ ...EMPTY_BANNER(), displayOrder: banners.length });
            }}
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Novo Banner
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-destructive/10 border-destructive/30 text-destructive'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Fechar aviso">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <ListCardsSkeleton count={3} variant="banner" />
      ) : banners.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <ImageIcon className="w-10 h-10 text-muted-foreground opacity-40 mx-auto" />
            <p className="text-sm font-medium text-foreground">
              Nenhum banner personalizado cadastrado ainda.
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Enquanto não houver banners ativos, a vitrine exibe o banner institucional padrão da
              livraria.
            </p>
            <Button
              size="sm"
              onClick={() => {
                setIsEditingExisting(false);
                setModalError(null);
                setModalBanner(EMPTY_BANNER());
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Criar Primeiro Banner
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {banners.map((banner, idx) => {
            const displayName = getBannerDisplayName(banner, idx);
            const hasText = hasBannerTextContent(banner);
            const imageOnly = Boolean(banner.imageUrl) && !hasText;

            return (
              <Card key={banner.id} className="overflow-hidden">
                <CardContent className="p-4 flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
                  {/* Visual Preview */}
                  <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center flex-1 min-w-0">
                    <div
                      className="w-full sm:w-56 h-28 rounded-xl overflow-hidden border border-border shrink-0 relative flex items-center justify-center p-3"
                      style={{
                        backgroundColor: banner.backgroundColor || '#1d4ed8',
                        color: banner.textColor || '#ffffff',
                      }}
                    >
                      {banner.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={banner.imageUrl}
                          alt={displayName}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : null}
                      {(banner.badgeText?.trim() || banner.title?.trim()) && (
                        <>
                          {banner.imageUrl && <div className="absolute inset-0 bg-black/30" />}
                          <div
                            className="relative z-10 text-center px-2 drop-shadow"
                            style={{ color: banner.imageUrl ? '#ffffff' : banner.textColor || '#ffffff' }}
                          >
                            {banner.badgeText?.trim() && (
                              <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-black/35 text-white mb-1">
                                {banner.badgeText}
                              </span>
                            )}
                            {banner.title?.trim() && (
                              <div className="text-xs font-bold line-clamp-2">
                                {banner.title}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-[10px]">
                          Ordem #{idx + 1}
                        </Badge>
                        <Badge variant={banner.active ? 'default' : 'secondary'} className="text-[10px]">
                          {banner.active ? 'Ativo na Loja' : 'Oculto'}
                        </Badge>
                        {imageOnly && (
                          <Badge variant="outline" className="text-[10px]">
                            Somente imagem
                          </Badge>
                        )}
                        {banner.ctaLabel?.trim() && (
                          <Badge variant="outline" className="text-[10px]">
                            Botão: {banner.ctaLabel}
                          </Badge>
                        )}
                        {!banner.ctaLabel?.trim() && banner.ctaHref?.trim() && (
                          <Badge variant="outline" className="text-[10px]">
                            Link: {banner.ctaHref}
                          </Badge>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-foreground truncate">{displayName}</h3>
                      {banner.subtitle?.trim() && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{banner.subtitle}</p>
                      )}
                      {(banner.startsAt || banner.endsAt) && (
                        <p className="text-[11px] text-muted-foreground">
                          Período: {banner.startsAt || 'Imediato'} até {banner.endsAt || 'Sem fim'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={idx === 0 || isSaving}
                      onClick={() => handleMove(idx, -1)}
                      title="Mover para cima"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={idx === banners.length - 1 || isSaving}
                      onClick={() => handleMove(idx, 1)}
                      title="Mover para baixo"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSaving}
                      onClick={() => handleToggleActive(banner)}
                    >
                      {banner.active ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 mr-1" />
                          Ocultar
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 mr-1" />
                          Ativar
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setIsEditingExisting(true);
                        setModalError(null);
                        setModalBanner({ ...banner });
                      }}
                    >
                      <Edit2 className="w-3.5 h-3.5 mr-1" />
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={isSaving}
                      onClick={() => handleDelete(banner)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Banner Modal */}
      {modalBanner && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h2 className="text-base font-bold text-foreground">
                {isEditingExisting ? 'Editar Banner' : 'Novo Banner da Loja'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalBanner(null);
                  setModalError(null);
                }}
                aria-label="Fechar modal"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {modalError}
                  </span>
                  <button type="button" onClick={() => setModalError(null)} aria-label="Fechar erro">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Image upload & live banner preview */}
              <div className="space-y-2">
                <Label className="text-xs">Pré-visualização & Imagem de Fundo (Opcional)</Label>
                <div
                  className="w-full h-40 rounded-xl border border-border overflow-hidden relative flex flex-col justify-center p-5"
                  style={{
                    backgroundColor: modalBanner.backgroundColor || '#1d4ed8',
                    color: modalBanner.textColor || '#ffffff',
                  }}
                >
                  {modalBanner.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={modalBanner.imageUrl}
                      alt={getBannerDisplayName(modalBanner)}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  {modalBanner.imageUrl && hasBannerTextContent(modalBanner) && (
                    <div className="absolute inset-0 bg-black/30" />
                  )}
                  {hasBannerTextContent(modalBanner) ? (
                    <div
                      className="relative z-10 max-w-md space-y-1.5"
                      style={{
                        color: modalBanner.imageUrl ? '#ffffff' : modalBanner.textColor || '#ffffff',
                      }}
                    >
                      {modalBanner.badgeText?.trim() && (
                        <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-white/20">
                          {modalBanner.badgeText}
                        </span>
                      )}
                      {modalBanner.title?.trim() && (
                        <div className="text-lg font-extrabold leading-tight">
                          {modalBanner.title}
                        </div>
                      )}
                      {modalBanner.subtitle?.trim() && (
                        <div className="text-xs opacity-90 line-clamp-2">{modalBanner.subtitle}</div>
                      )}
                      {modalBanner.ctaLabel?.trim() && (
                        <div className="pt-1">
                          <span className="inline-block text-[11px] font-semibold px-2.5 py-1 rounded bg-white text-slate-900">
                            {modalBanner.ctaLabel}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : !modalBanner.imageUrl ? (
                    <div className="relative z-10 text-center text-xs opacity-80">
                      Envie uma imagem ou preencha um título abaixo
                    </div>
                  ) : null}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadBannerImage}
                  className="hidden"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    isLoading={uploadingImg}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                    Enviar Imagem para Banner
                  </Button>
                  {modalBanner.imageUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setModalBanner({ ...modalBanner, imageUrl: '' })}
                    >
                      Remover Imagem
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Título Principal (opcional)</Label>
                  <Input
                    value={modalBanner.title || ''}
                    onChange={(e) => {
                      setModalError(null);
                      setModalBanner({ ...modalBanner, title: e.target.value });
                    }}
                    placeholder="Deixe vazio para usar banner apenas com imagem"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Subtítulo / Descrição (opcional)</Label>
                  <Input
                    value={modalBanner.subtitle || ''}
                    onChange={(e) => setModalBanner({ ...modalBanner, subtitle: e.target.value })}
                    placeholder="Condições especiais em títulos selecionados e e-books..."
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Etiqueta / Badge (opcional)</Label>
                  <Input
                    value={modalBanner.badgeText || ''}
                    onChange={(e) => setModalBanner({ ...modalBanner, badgeText: e.target.value })}
                    placeholder="Ex.: Destaque, Lançamentos 2026"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Texto do Botão / CTA (opcional)</Label>
                  <Input
                    value={modalBanner.ctaLabel || ''}
                    onChange={(e) => setModalBanner({ ...modalBanner, ctaLabel: e.target.value })}
                    placeholder="Ex.: Explorar Catálogo"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs">Link de Destino (opcional)</Label>
                    {modalBanner.ctaHref && (
                      <button
                        type="button"
                        onClick={() => setModalBanner({ ...modalBanner, ctaHref: '' })}
                        className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                      >
                        Limpar link
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {QUICK_ROUTES.map((rt) => (
                      <button
                        key={rt.href}
                        type="button"
                        onClick={() => setModalBanner({ ...modalBanner, ctaHref: rt.href })}
                        className="px-2 py-1 rounded border border-border bg-muted/50 hover:bg-muted text-[11px] cursor-pointer"
                      >
                        {rt.label}
                      </button>
                    ))}
                  </div>
                  <Input
                    value={modalBanner.ctaHref || ''}
                    onChange={(e) => setModalBanner({ ...modalBanner, ctaHref: e.target.value })}
                    placeholder="Ex.: /store?tab=PROMOS ou https://... (opcional)"
                    className="h-9 text-xs font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Se houver link sem texto de botão, clicar em qualquer área do banner abrirá o destino.
                  </p>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Cor de Fundo</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={modalBanner.backgroundColor || '#1d4ed8'}
                      onChange={(e) =>
                        setModalBanner({ ...modalBanner, backgroundColor: e.target.value })
                      }
                      className="w-10 h-9 rounded border border-input cursor-pointer bg-transparent"
                    />
                    <Input
                      value={modalBanner.backgroundColor || '#1d4ed8'}
                      onChange={(e) =>
                        setModalBanner({ ...modalBanner, backgroundColor: e.target.value })
                      }
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Cor do Texto</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={modalBanner.textColor || '#ffffff'}
                      onChange={(e) => setModalBanner({ ...modalBanner, textColor: e.target.value })}
                      className="w-10 h-9 rounded border border-input cursor-pointer bg-transparent"
                    />
                    <Input
                      value={modalBanner.textColor || '#ffffff'}
                      onChange={(e) => setModalBanner({ ...modalBanner, textColor: e.target.value })}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Data Início (opcional)</Label>
                  <Input
                    type="date"
                    value={modalBanner.startsAt || ''}
                    onChange={(e) => setModalBanner({ ...modalBanner, startsAt: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Data Término (opcional)</Label>
                  <Input
                    type="date"
                    value={modalBanner.endsAt || ''}
                    onChange={(e) => setModalBanner({ ...modalBanner, endsAt: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={modalBanner.active}
                  onChange={(e) => setModalBanner({ ...modalBanner, active: e.target.checked })}
                />
                Banner ativo e visível na vitrine
              </label>
            </div>

            <div className="px-6 py-4 border-t border-border flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setModalBanner(null);
                  setModalError(null);
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" isLoading={isSaving}>
                Salvar Banner
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
