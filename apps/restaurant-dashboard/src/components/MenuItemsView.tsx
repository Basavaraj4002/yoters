'use client';

import React, { useState } from 'react';
import { DietaryType } from '@yoters/shared-types';
import { Category, MenuItem, MenuApiClient } from '@/lib/api';
import { Plus, Search, Pencil, Trash2, UtensilsCrossed, X, Clock } from 'lucide-react';

interface MenuItemsViewProps {
  restaurantId: string;
  token: string;
  categories: Category[];
  items: MenuItem[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const DIETARY_DOT: Record<string, string> = {
  VEG: 'border-emerald-600 text-emerald-600',
  VEGAN: 'border-emerald-700 text-emerald-700',
  EGG: 'border-amber-500 text-amber-500',
  NON_VEG: 'border-red-600 text-red-600',
};

export function MenuItemsView({
  restaurantId,
  token,
  categories,
  items,
  onRefresh,
  onNotify,
}: MenuItemsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('ALL');
  const [availability, setAvailability] = useState<'ALL' | 'AVAILABLE' | '86ED'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    categoryId: categories[0]?.id || '',
    dietaryType: DietaryType.VEG,
    priceRupees: 150,
    preparationTimeMinutes: 15,
    imageUrl: '',
  });

  const filtered = items.filter((item) => {
    if (categoryId !== 'ALL' && item.categoryId !== categoryId) return false;
    if (availability === 'AVAILABLE' && !item.isAvailable) return false;
    if (availability === '86ED' && item.isAvailable) return false;
    if (search && !item.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      categoryId: categories[0]?.id || '',
      dietaryType: DietaryType.VEG,
      priceRupees: 150,
      preparationTimeMinutes: 15,
      imageUrl: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: MenuItem) => {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description || '',
      categoryId: item.categoryId,
      dietaryType: item.dietaryType,
      priceRupees: Math.round(item.basePricePaise / 100),
      preparationTimeMinutes: item.preparationTimeMinutes,
      imageUrl: item.images?.[0]?.imageUrl || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const trimmedImageUrl = form.imageUrl.trim();
      const payload = {
        name: form.name,
        description: form.description,
        categoryId: form.categoryId || categories[0]?.id,
        dietaryType: form.dietaryType,
        basePricePaise: Math.round(Number(form.priceRupees) * 100),
        preparationTimeMinutes: Number(form.preparationTimeMinutes),
        imageUrls: editing
          ? trimmedImageUrl
            ? [trimmedImageUrl]
            : []
          : trimmedImageUrl
            ? [trimmedImageUrl]
            : undefined,
      };
      if (editing) {
        await MenuApiClient.updateItem(restaurantId, editing.id, payload, token);
        onNotify(`Updated "${form.name}"`);
      } else {
        await MenuApiClient.createItem(restaurantId, payload, token);
        onNotify(`Added "${form.name}" to menu`);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save menu item', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: MenuItem) => {
    try {
      await MenuApiClient.toggleAvailability(restaurantId, item.id, !item.isAvailable, token);
      onNotify(`${item.name} marked ${!item.isAvailable ? 'In Stock' : "86'd (Unavailable)"}`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to toggle availability', true);
    }
  };

  const handleDelete = async (item: MenuItem) => {
    if (!confirm(`Delete "${item.name}"?`)) return;
    try {
      await MenuApiClient.deleteItem(restaurantId, item.id, token);
      onNotify(`Deleted "${item.name}"`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete item', true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Menu Items & 86-ing</h1>
          <p className="text-xs text-slate-500">Toggle stock availability in one click or update prices and photos</p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Menu Item
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-xl border border-slate-200">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dishes..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#ff334b]"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex gap-1">
          {(['ALL', 'AVAILABLE', '86ED'] as const).map((a) => (
            <button
              key={a}
              onClick={() => setAvailability(a)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                availability === a ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {a === 'ALL' ? 'All' : a === 'AVAILABLE' ? 'In Stock' : "86'd"}
            </button>
          ))}
        </div>
      </div>

      {/* Items Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <UtensilsCrossed className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No menu items found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`bg-white rounded-xl border p-4 flex gap-3.5 transition-opacity ${
                item.isAvailable ? 'border-slate-200' : 'border-red-200 bg-red-50/20 opacity-80'
              }`}
            >
              <div className="w-20 h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center border border-slate-200">
                {item.images?.[0]?.imageUrl ? (
                  <img src={item.images[0].imageUrl} alt={item.name} className="w-full h-full object-cover" />
                ) : (
                  <UtensilsCrossed className="w-6 h-6 text-slate-300" />
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 ${
                          DIETARY_DOT[item.dietaryType] || 'border-slate-400'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 truncate">{item.name}</h3>
                    </div>
                    <span className="text-sm font-bold text-slate-900 shrink-0">
                      ₹{Math.round(item.basePricePaise / 100)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{item.description}</p>
                </div>

                <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="w-3 h-3" /> {item.preparationTimeMinutes}m
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleToggle(item)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        item.isAvailable
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-red-100 text-red-700 hover:bg-red-200'
                      }`}
                    >
                      {item.isAvailable ? 'In Stock' : "86'd"}
                    </button>
                    <button
                      onClick={() => openEdit(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Menu Item' : 'Add Menu Item'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Dish Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
                <select
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Dietary Type</label>
                <select
                  value={form.dietaryType}
                  onChange={(e) => setForm({ ...form, dietaryType: e.target.value as DietaryType })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  <option value={DietaryType.VEG}>VEG</option>
                  <option value={DietaryType.NON_VEG}>NON_VEG</option>
                  <option value={DietaryType.EGG}>EGG</option>
                  <option value={DietaryType.VEGAN}>VEGAN</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Price (₹)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={form.priceRupees}
                  onChange={(e) => setForm({ ...form, priceRupees: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Prep Time (mins)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={form.preparationTimeMinutes}
                  onChange={(e) => setForm({ ...form, preparationTimeMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Image URL (optional)</label>
                <input
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="http://localhost:3000/uploads/menu-items/masala-dosa.jpg"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#ff334b] text-white text-xs font-semibold"
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Dish'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
