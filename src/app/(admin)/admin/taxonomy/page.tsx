'use client';

import React, { useState, useEffect } from 'react';
import { taxonomyApi } from '@/lib/api/taxonomy';
import type { Category, Author, Publisher } from '@/types/catalog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Pagination, usePagination } from '@/components/ui/pagination';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import {
  Tags,
  BookUser,
  Building,
  Plus,
  Edit2,
  Trash2,
  Search,
  RefreshCw,
  X,
  CheckCircle,
} from 'lucide-react';

type TaxonomyTab = 'categories' | 'authors' | 'publishers';

export default function TaxonomyPage() {
  const [activeTab, setActiveTab] = useState<TaxonomyTab>('categories');
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Datasets
  const [categories, setCategories] = useState<Category[]>([]);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [publishers, setPublishers] = useState<Publisher[]>([]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Category | Author | Publisher | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    slugOrBio: '',
    extra: '',
    active: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [cats, auts, pubs] = await Promise.all([
        taxonomyApi.listCategories().catch(() => [
          { id: 'cat-1', name: 'Ficção Literária', slug: 'ficcao-literaria', description: 'Romances clássicos e contemporâneos', active: true },
          { id: 'cat-2', name: 'História & Filosofia', slug: 'historia-filosofia', description: 'Obras de pensamento e ensaios', active: true },
          { id: 'cat-3', name: 'Tecnologia & Computação', slug: 'tecnologia', description: 'Engenharia de software e programação', active: true },
        ]),
        taxonomyApi.listAuthors().catch(() => [
          { id: 'aut-1', name: 'Machado de Assis', nationality: 'Brasileira', biography: 'Fundador da Academia Brasileira de Letras', active: true },
          { id: 'aut-2', name: 'Clarice Lispector', nationality: 'Brasileira / Ucraniana', biography: 'Grande romancista do modernismo', active: true },
          { id: 'aut-3', name: 'George Orwell', nationality: 'Britânica', biography: 'Autor de 1984 e A Revolução dos Bichos', active: true },
        ]),
        taxonomyApi.listPublishers().catch(() => [
          { id: 'pub-1', name: 'Companhia das Letras', cnpj: '55.789.123/0001-44', website: 'https://companhiadasletras.com.br', active: true },
          { id: 'pub-2', name: 'Editora Record', cnpj: '33.123.456/0001-78', website: 'https://grupoeditorialrecord.com.br', active: true },
          { id: 'pub-3', name: 'Novatec Editora', cnpj: '61.987.654/0001-12', website: 'https://novatec.com.br', active: true },
        ]),
      ]);

      setCategories(cats);
      setAuthors(auts);
      setPublishers(pubs);
    } catch {
      // Ignora erro geral de carregamento
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormData({ name: '', slugOrBio: '', extra: '', active: true });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: Category | Author | Publisher) => {
    setEditingItem(item);
    if (activeTab === 'categories') {
      const cat = item as Category;
      setFormData({ name: cat.name, slugOrBio: cat.slug, extra: cat.description || '', active: cat.active });
    } else if (activeTab === 'authors') {
      const aut = item as Author;
      setFormData({ name: aut.name, slugOrBio: aut.biography || '', extra: aut.nationality || '', active: aut.active });
    } else {
      const pub = item as Publisher;
      setFormData({ name: pub.name, slugOrBio: pub.cnpj || '', extra: pub.website || '', active: pub.active });
    }
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Deseja realmente excluir esta entrada de taxonomia?')) return;
    try {
      if (activeTab === 'categories') {
        await taxonomyApi.deleteCategory(id);
        setCategories((prev) => prev.filter((i) => i.id !== id));
      } else if (activeTab === 'authors') {
        await taxonomyApi.deleteAuthor(id);
        setAuthors((prev) => prev.filter((i) => i.id !== id));
      } else {
        await taxonomyApi.deletePublisher(id);
        setPublishers((prev) => prev.filter((i) => i.id !== id));
      }
    } catch {
      alert('Falha ao remover item.');
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (activeTab === 'categories') {
        const payload: Partial<Category> = {
          name: formData.name,
          slug: formData.slugOrBio || formData.name.toLowerCase().replace(/\s+/g, '-'),
          description: formData.extra,
          active: formData.active,
        };
        if (editingItem) {
          const updated = await taxonomyApi.updateCategory(editingItem.id, payload);
          setCategories((prev) => prev.map((c) => (c.id === editingItem.id ? updated : c)));
        } else {
          const created = await taxonomyApi.createCategory(payload);
          setCategories((prev) => [created, ...prev]);
        }
      } else if (activeTab === 'authors') {
        const payload: Partial<Author> = {
          name: formData.name,
          biography: formData.slugOrBio,
          nationality: formData.extra,
          active: formData.active,
        };
        if (editingItem) {
          const updated = await taxonomyApi.updateAuthor(editingItem.id, payload);
          setAuthors((prev) => prev.map((a) => (a.id === editingItem.id ? updated : a)));
        } else {
          const created = await taxonomyApi.createAuthor(payload);
          setAuthors((prev) => [created, ...prev]);
        }
      } else {
        const payload: Partial<Publisher> = {
          name: formData.name,
          cnpj: formData.slugOrBio,
          website: formData.extra,
          active: formData.active,
        };
        if (editingItem) {
          const updated = await taxonomyApi.updatePublisher(editingItem.id, payload);
          setPublishers((prev) => prev.map((p) => (p.id === editingItem.id ? updated : p)));
        } else {
          const created = await taxonomyApi.createPublisher(payload);
          setPublishers((prev) => [created, ...prev]);
        }
      }
      setIsModalOpen(false);
    } catch {
      alert('Erro ao salvar item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtros de busca
  const filteredCategories = categories.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredAuthors = authors.filter((a) =>
    a.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const filteredPublishers = publishers.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const catPag = usePagination(filteredCategories, 20);
  const autPag = usePagination(filteredAuthors, 20);
  const pubPag = usePagination(filteredPublishers, 20);
  const activePag =
    activeTab === 'categories' ? catPag : activeTab === 'authors' ? autPag : pubPag;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Tags className="w-7 h-7 text-primary" />
            Taxonomia do Acervo
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gestão estruturada de Categorias, Autores e Editoras para o catálogo
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Atualizar
          </Button>
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="w-4 h-4 mr-1.5" />
            Adicionar {activeTab === 'categories' ? 'Categoria' : activeTab === 'authors' ? 'Autor' : 'Editora'}
          </Button>
        </div>
      </div>

      {/* Tabs Selector */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => { setActiveTab('categories'); setSearchQuery(''); }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'categories' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Tags className="w-4 h-4" />
          Categorias ({categories.length})
        </button>
        <button
          onClick={() => { setActiveTab('authors'); setSearchQuery(''); }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'authors' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <BookUser className="w-4 h-4" />
          Autores ({authors.length})
        </button>
        <button
          onClick={() => { setActiveTab('publishers'); setSearchQuery(''); }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'publishers' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted'
          }`}
        >
          <Building className="w-4 h-4" />
          Editoras ({publishers.length})
        </button>
      </div>

      {/* Search Input */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder={`Buscar em ${activeTab}...`}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Tab Contents Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase font-medium border-b border-border">
                {activeTab === 'categories' && (
                  <tr>
                    <th className="px-6 py-3">Categoria</th>
                    <th className="px-6 py-3">Slug Amigável</th>
                    <th className="px-6 py-3">Descrição</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Ações</th>
                  </tr>
                )}
                {activeTab === 'authors' && (
                  <tr>
                    <th className="px-6 py-3">Autor</th>
                    <th className="px-6 py-3">Nacionalidade</th>
                    <th className="px-6 py-3">Biografia</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Ações</th>
                  </tr>
                )}
                {activeTab === 'publishers' && (
                  <tr>
                    <th className="px-6 py-3">Editora</th>
                    <th className="px-6 py-3">CNPJ</th>
                    <th className="px-6 py-3">Website</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Ações</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <TableRowsSkeleton rows={6} columns={5} />
                ) : activeTab === 'categories' ? (
                  catPag.paginatedItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30">
                      <td className="px-6 py-4 font-medium text-foreground">{item.name}</td>
                      <td className="px-6 py-4 font-mono text-xs text-muted-foreground">{item.slug}</td>
                      <td className="px-6 py-4 text-xs text-muted-foreground max-w-xs truncate">{item.description || '-'}</td>
                      <td className="px-6 py-4">
                        <Badge variant={item.active ? 'default' : 'secondary'} className="text-[11px]">
                          {item.active ? 'Ativa' : 'Inativa'}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(item)}>
                            <Edit2 className="w-4 h-4 text-muted-foreground" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id)}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : activeTab === 'authors' ? (
                  autPag.paginatedItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30">
                      <td className="px-6 py-4 font-medium text-foreground">{item.name}</td>
                      <td className="px-6 py-4 text-xs text-muted-foreground">{item.nationality || '-'}</td>
                      <td className="px-6 py-4 text-xs text-muted-foreground max-w-xs truncate">{item.biography || '-'}</td>
                      <td className="px-6 py-4">
                        <Badge variant={item.active ? 'default' : 'secondary'} className="text-[11px]">
                          {item.active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(item)}>
                            <Edit2 className="w-4 h-4 text-muted-foreground" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id)}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  pubPag.paginatedItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30">
                      <td className="px-6 py-4 font-medium text-foreground">{item.name}</td>
                      <td className="px-6 py-4 font-mono text-xs text-muted-foreground">{item.cnpj || '-'}</td>
                      <td className="px-6 py-4 text-xs text-primary hover:underline">
                        {item.website ? (
                          <a href={item.website} target="_blank" rel="noopener noreferrer">
                            {item.website}
                          </a>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <Badge variant={item.active ? 'default' : 'secondary'} className="text-[11px]">
                          {item.active ? 'Ativa' : 'Inativa'}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(item)}>
                            <Edit2 className="w-4 h-4 text-muted-foreground" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id)}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
        <Pagination
          page={activePag.page}
          totalPages={activePag.totalPages}
          totalItems={activePag.totalItems}
          pageSize={activePag.pageSize}
          onPageChange={activePag.setPage}
          onPageSizeChange={activePag.setPageSize}
          pageSizeOptions={[10, 20, 50]}
        />
      </Card>

      {/* Modal de Criação / Edição */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card border border-border w-full max-w-md rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-base font-bold text-foreground">
                {editingItem ? 'Editar' : 'Cadastrar'}{' '}
                {activeTab === 'categories' ? 'Categoria' : activeTab === 'authors' ? 'Autor' : 'Editora'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="item-name">Nome</Label>
                <Input
                  id="item-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder={activeTab === 'categories' ? 'Ex: Ficção Científica' : activeTab === 'authors' ? 'Ex: Machado de Assis' : 'Ex: Companhia das Letras'}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="item-slugOrBio">
                  {activeTab === 'categories' ? 'Slug URL' : activeTab === 'authors' ? 'Biografia Breve' : 'CNPJ'}
                </Label>
                <Input
                  id="item-slugOrBio"
                  value={formData.slugOrBio}
                  onChange={(e) => setFormData({ ...formData, slugOrBio: e.target.value })}
                  placeholder={activeTab === 'categories' ? 'ficcao-cientifica' : activeTab === 'authors' ? 'Resumo da carreira...' : '00.000.000/0000-00'}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="item-extra">
                  {activeTab === 'categories' ? 'Descrição' : activeTab === 'authors' ? 'Nacionalidade' : 'Website'}
                </Label>
                <Input
                  id="item-extra"
                  value={formData.extra}
                  onChange={(e) => setFormData({ ...formData, extra: e.target.value })}
                  placeholder={activeTab === 'categories' ? 'Descrição da categoria...' : activeTab === 'authors' ? 'Brasileira' : 'https://...'}
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="item-active"
                  checked={formData.active}
                  onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                  className="rounded border-input text-primary focus:ring-primary"
                />
                <Label htmlFor="item-active" className="text-xs cursor-pointer">
                  Entrada ativa no catálogo
                </Label>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isSubmitting}>
                  Salvar
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
