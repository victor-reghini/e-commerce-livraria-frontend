'use client';

import React, { useEffect, useRef, useState } from 'react';
import { settingsApi } from '@/lib/api/settings';
import { useTenantStore } from '@/lib/stores/tenantStore';
import { formatCNPJ } from '@/lib/utils/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ListCardsSkeleton } from '@/components/ui/skeleton';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  ImagePlus,
  Palette,
  RefreshCw,
  Save,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';

const PRESET_COLORS = [
  { name: 'Azul Royal', hex: '#2563eb' },
  { name: 'Índigo Acadêmico', hex: '#4f46e5' },
  { name: 'Verde Esmeralda', hex: '#059669' },
  { name: 'Bordô Editorial', hex: '#9f1239' },
  { name: 'Âmbar Clássico', hex: '#b45309' },
  { name: 'Ardósia Escuro', hex: '#1e293b' },
];

export default function LibrarySettingsPage() {
  const { fetchTenantInfo, applyBrandColors } = useTenantStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Tenant core fields
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Branding & public info inside settings
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#2563eb');
  const [secondaryColor, setSecondaryColor] = useState('#0f172a');
  const [tagline, setTagline] = useState('');
  const [topBarMessage, setTopBarMessage] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [address, setAddress] = useState('');
  const [footerText, setFooterText] = useState('');

  const loadConfig = async () => {
    setIsLoading(true);
    try {
      const tenant = await settingsApi.getCurrentTenant();
      setSlug(tenant.slug || '');
      setName(tenant.name || '');
      setTradeName(tenant.tradeName || '');
      setCnpj(tenant.cnpj ? formatCNPJ(tenant.cnpj) : '');
      setEmail(tenant.email || '');
      setPhone(tenant.phone || '');

      const s = tenant.settings || {};
      const resolvedLogo =
        (typeof s.logoUrl === 'string' ? s.logoUrl : '') ||
        (typeof s.logo_url === 'string' ? s.logo_url : '');
      const resolvedColor =
        (typeof s.primaryColor === 'string' ? s.primaryColor : '') ||
        (typeof s.primary_color === 'string' ? s.primary_color : '') ||
        '#2563eb';
      const resolvedSecondary =
        (typeof s.secondaryColor === 'string' ? s.secondaryColor : '') ||
        (typeof s.secondary_color === 'string' ? s.secondary_color : '') ||
        '#0f172a';

      setLogoUrl(resolvedLogo);
      setPrimaryColor(resolvedColor);
      setSecondaryColor(resolvedSecondary);
      setTagline(typeof s.tagline === 'string' ? s.tagline : '');
      setTopBarMessage(typeof s.topBarMessage === 'string' ? s.topBarMessage : '');
      setSupportEmail(typeof s.supportEmail === 'string' ? s.supportEmail : '');
      setSupportPhone(typeof s.supportPhone === 'string' ? s.supportPhone : '');
      setWhatsappNumber(typeof s.whatsappNumber === 'string' ? s.whatsappNumber : '');
      setInstagramUrl(typeof s.instagramUrl === 'string' ? s.instagramUrl : '');
      setFacebookUrl(typeof s.facebookUrl === 'string' ? s.facebookUrl : '');
      setAddress(typeof s.address === 'string' ? s.address : '');
      setFooterText(typeof s.footerText === 'string' ? s.footerText : '');
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível carregar as configurações da livraria.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setFeedback(null);
    try {
      const uploaded = await settingsApi.uploadAssetFile('branding', file);
      setLogoUrl(uploaded.publicUrl);
      setFeedback({
        type: 'success',
        text: 'Logo enviada com sucesso. Clique em "Salvar Configurações" para aplicar em toda a plataforma.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha no upload da logo para o storage.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setFeedback({
        type: 'error',
        text: 'Nome da livraria e e-mail principal são obrigatórios.',
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      await settingsApi.updateCurrentTenant({
        name: name.trim(),
        tradeName: tradeName.trim(),
        cnpj: cnpj.trim(),
        email: email.trim(),
        phone: phone.trim(),
        settings: {
          logoUrl,
          logo_url: logoUrl,
          primaryColor,
          primary_color: primaryColor,
          secondaryColor,
          tagline: tagline.trim(),
          topBarMessage: topBarMessage.trim(),
          supportEmail: supportEmail.trim(),
          supportPhone: supportPhone.trim(),
          whatsappNumber: whatsappNumber.trim(),
          instagramUrl: instagramUrl.trim(),
          facebookUrl: facebookUrl.trim(),
          address: address.trim(),
          footerText: footerText.trim(),
        },
      });
      applyBrandColors(primaryColor);
      await fetchTenantInfo();
      setFeedback({
        type: 'success',
        text: 'Configurações da livraria salvas e aplicadas imediatamente na loja e no painel.',
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Erro ao salvar as configurações da livraria.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <ListCardsSkeleton count={3} variant="form" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Building2 className="w-7 h-7 text-primary" />
            Configuração da Livraria
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Logo oficial, cores da marca, mensagens da vitrine, dados cadastrais e rodapé
          </p>
        </div>
        <div className="flex items-center gap-2">
          {slug && (
            <Badge variant="outline" className="font-mono text-xs">
              Slug: {slug}
            </Badge>
          )}
          <Button type="button" variant="outline" size="sm" onClick={loadConfig}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Recarregar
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

      <form onSubmit={handleSave} className="space-y-6">
        {/* Identidade Visual */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Palette className="w-4 h-4 text-primary" />
              Identidade Visual & Branding
            </CardTitle>
            <CardDescription className="text-xs">
              A logo e as cores são aplicadas no cabeçalho da loja virtual, tela de login e menu
              administrativo.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex flex-col md:flex-row gap-6 items-start">
              {/* Logo preview & upload */}
              <div className="space-y-2">
                <Label className="text-xs">Logo da Livraria</Label>
                <div className="w-48 h-24 rounded-xl border border-border bg-white dark:bg-zinc-900 flex items-center justify-center p-3 overflow-hidden">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt="Logo da Livraria"
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-muted-foreground text-xs gap-1">
                      <BookOpen className="w-7 h-7 opacity-40" />
                      <span>Sem logo</span>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    isLoading={uploadingLogo}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                    Enviar Logo
                  </Button>
                  {logoUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setLogoUrl('')}
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1 text-destructive" />
                      Remover
                    </Button>
                  )}
                </div>
              </div>

              {/* Colors & Taglines */}
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                <div className="space-y-1.5">
                  <Label className="text-xs">Cor Primária</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="w-10 h-9 rounded border border-input cursor-pointer bg-transparent"
                    />
                    <Input
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        onClick={() => setPrimaryColor(c.hex)}
                        className="w-5 h-5 rounded-full border border-border cursor-pointer"
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Cor Secundária</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={secondaryColor}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className="w-10 h-9 rounded border border-input cursor-pointer bg-transparent"
                    />
                    <Input
                      value={secondaryColor}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Slogan / Subtítulo da Livraria</Label>
                  <Input
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Livros acadêmicos, literatura e publicações universitárias"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Mensagem da Barra Superior da Loja</Label>
                  <Input
                    value={topBarMessage}
                    onChange={(e) => setTopBarMessage(e.target.value)}
                    placeholder="Frete grátis em compras acima de R$ 150,00 ou retirada presencial na Livraria!"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Dados Cadastrais & Contato */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-primary" />
              Dados da Livraria, Atendimento & Rodapé
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Nome da Livraria *</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Razão Social / Nome Fantasia</Label>
              <Input
                value={tradeName}
                onChange={(e) => setTradeName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">CNPJ</Label>
              <Input
                value={cnpj}
                maxLength={18}
                onChange={(e) => setCnpj(formatCNPJ(e.target.value))}
                placeholder="00.000.000/0000-00"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">E-mail Institucional *</Label>
              <Input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Telefone Principal</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(44) 3011-0000"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">WhatsApp de Atendimento</Label>
              <Input
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="(44) 99999-0000"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">E-mail de Suporte da Loja</Label>
              <Input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                placeholder="atendimento@livraria.com.br"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Telefone de Suporte</Label>
              <Input
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Instagram (@ ou link)</Label>
              <Input
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://instagram.com/..."
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Endereço Físico (para retirada e rodapé)</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Av. Colombo, 5790 - Maringá/PR"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Facebook (link)</Label>
              <Input
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="https://facebook.com/..."
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <Label className="text-xs">Texto Personalizado do Rodapé</Label>
              <Input
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="Editora e Livraria Universitária — Todos os direitos reservados."
                className="h-9 text-xs"
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" isLoading={isSaving}>
            <Save className="w-4 h-4 mr-2" />
            Salvar Configurações da Livraria
          </Button>
        </div>
      </form>
    </div>
  );
}
