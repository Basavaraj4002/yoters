'use client';

import React, { useState } from 'react';
import { Category, MenuApiClient } from '@/lib/api';
import { FolderKanban, Plus, Trash2, X } from 'lucide-react';

interface CategoriesViewProps {
  restaurantId: string;
  token: string;
  categories: Category[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function CategoriesView({
  restaurantId,
  token,
  categories,
  onRefresh,
  onNotify,
}: CategoriesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await MenuApiClient.createCategory(restaurantId, { name: name.trim(), description: description.trim() || undefined }, token);
      onNotify(`Category "${name}" created`);
      setModalOpen(false);
      setName('');
      setDescription('');
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to create category', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: Category) => {
    if (!confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await MenuApiClient.deleteCategory(restaurantId, cat.id, token);
      onNotify(`Deleted category "${cat.name}"`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete category', true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Menu Categories</h1>
          <p className="text-xs text-slate-500">Organize your menu into clear sections for diners</p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      {categories.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <FolderKanban className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No categories yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <div key={cat.id} className="bg-white rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-mono text-slate-400 uppercase">Order #{cat.displayOrder}</span>
                <h3 className="text-sm font-bold text-slate-900 mt-0.5">{cat.name}</h3>
                {cat.description && <p className="text-xs text-slate-500 mt-1">{cat.description}</p>}
              </div>
              <button
                onClick={() => handleDelete(cat)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">New Menu Category</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Signature Dosas"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description (optional)</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#ff334b] text-white text-xs font-semibold">
                {saving ? 'Creating...' : 'Create Category'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
