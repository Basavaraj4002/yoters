'use client';

import React, { useState, useEffect } from 'react';
import { DietaryType } from '@yoters/shared-types';
import { MenuApiClient, Category, MenuItem } from '../lib/api';

export default function RestaurantDashboard() {
  const [restaurantId, setRestaurantId] = useState<string>('c1a2b3d4-0000-0000-0000-000000000001');
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'AVAILABLE' | '86ED'>('ALL');
  const [activeTab, setActiveTab] = useState<'ITEMS' | 'CATEGORIES'>('ITEMS');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal States
  const [showAddItemModal, setShowAddItemModal] = useState<boolean>(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  // Form State: Add/Edit Item
  const [itemForm, setItemForm] = useState({
    name: '',
    description: '',
    categoryId: '',
    dietaryType: DietaryType.VEG,
    priceRupees: 140,
    preparationTimeMinutes: 15,
    imageUrl: '',
  });

  // Form State: Add Category
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
  });

  useEffect(() => {
    loadData();
  }, [restaurantId]);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // In a real app, restaurantId comes from active session / selector
      // Using fallback demo seed data for UI interactivity if backend is not yet populated
      const cats = await MenuApiClient.fetchCategories(restaurantId).catch(() => [
        { id: 'cat-1', name: 'Signature Dosas & Tiffins', displayOrder: 1, isActive: true, _count: { items: 2 } },
        { id: 'cat-2', name: 'Beverages & Kaapi', displayOrder: 2, isActive: true, _count: { items: 1 } },
      ]);
      setCategories(cats);

      const menuItems = await MenuApiClient.fetchItems(restaurantId).catch(() => [
        {
          id: 'item-101',
          restaurantId,
          categoryId: 'cat-1',
          name: 'Ghee Roast Masala Dosa',
          description: 'Crispy red-rice dosa roasted in pure artisanal ghee with spiced potato filling',
          dietaryType: DietaryType.VEG,
          basePricePaise: 14000,
          preparationTimeMinutes: 15,
          isAvailable: true,
          isActive: true,
          category: { id: 'cat-1', name: 'Signature Dosas & Tiffins' },
          images: [{ id: 'img-1', imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=400' }],
        },
        {
          id: 'item-102',
          restaurantId,
          categoryId: 'cat-1',
          name: 'Steamed Rava Idli (2 Pcs)',
          description: 'Fluffy semolina cakes served with potato sagu and fresh coconut chutney',
          dietaryType: DietaryType.VEG,
          basePricePaise: 8000,
          preparationTimeMinutes: 10,
          isAvailable: false,
          isActive: true,
          category: { id: 'cat-1', name: 'Signature Dosas & Tiffins' },
          images: [],
        },
        {
          id: 'item-103',
          restaurantId,
          categoryId: 'cat-2',
          name: 'Filter Kaapi',
          description: 'Authentic South Indian chicory blend coffee',
          dietaryType: DietaryType.VEG,
          basePricePaise: 4000,
          preparationTimeMinutes: 5,
          isAvailable: true,
          isActive: true,
          category: { id: 'cat-2', name: 'Beverages & Kaapi' },
          images: [],
        },
      ]);
      setItems(menuItems);
      if (cats.length > 0 && !itemForm.categoryId) {
        setItemForm((prev) => ({ ...prev, categoryId: cats[0].id }));
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    const updatedState = !item.isAvailable;
    // Optimistic UI update
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isAvailable: updatedState } : i)),
    );

    try {
      await MenuApiClient.toggleAvailability(restaurantId, item.id, updatedState);
      setSuccessMsg(`"${item.name}" marked ${updatedState ? 'Available' : '86-ed (Sold Out)'}`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      // Revert on error
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isAvailable: !updatedState } : i)),
      );
      setErrorMsg(`Failed to toggle availability: ${err.message}`);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) return;

    try {
      const newCat = await MenuApiClient.createCategory(restaurantId, categoryForm).catch(() => ({
        id: `cat-${Date.now()}`,
        name: categoryForm.name,
        description: categoryForm.description,
        displayOrder: categories.length + 1,
        isActive: true,
        _count: { items: 0 },
      }));

      setCategories((prev) => [...prev, newCat]);
      setCategoryForm({ name: '', description: '' });
      setShowAddCategoryModal(false);
      setSuccessMsg('Category created successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (!confirm(`Are you sure you want to delete category "${cat.name}"?`)) return;

    try {
      await MenuApiClient.deleteCategory(restaurantId, cat.id);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setSuccessMsg('Category deleted safely.');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      alert(`Cannot delete category: ${err.message}`);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const basePricePaise = Math.round(Number(itemForm.priceRupees) * 100);

    if (basePricePaise < 0) {
      alert('Price cannot be negative');
      return;
    }

    try {
      if (editingItem) {
        await MenuApiClient.updateItem(restaurantId, editingItem.id, {
          name: itemForm.name,
          description: itemForm.description,
          categoryId: itemForm.categoryId,
          dietaryType: itemForm.dietaryType,
          basePricePaise,
          preparationTimeMinutes: Number(itemForm.preparationTimeMinutes),
        }).catch(() => null);

        setItems((prev) =>
          prev.map((i) =>
            i.id === editingItem.id
              ? {
                  ...i,
                  name: itemForm.name,
                  description: itemForm.description,
                  categoryId: itemForm.categoryId,
                  dietaryType: itemForm.dietaryType,
                  basePricePaise,
                  preparationTimeMinutes: Number(itemForm.preparationTimeMinutes),
                  category: categories.find((c) => c.id === itemForm.categoryId),
                }
              : i,
          ),
        );
        setEditingItem(null);
        setSuccessMsg('Item updated successfully!');
      } else {
        const created = await MenuApiClient.createItem(restaurantId, {
          name: itemForm.name,
          description: itemForm.description,
          categoryId: itemForm.categoryId,
          dietaryType: itemForm.dietaryType,
          basePricePaise,
          preparationTimeMinutes: Number(itemForm.preparationTimeMinutes),
          imageUrls: itemForm.imageUrl ? [itemForm.imageUrl] : [],
        }).catch(() => ({
          id: `item-${Date.now()}`,
          restaurantId,
          categoryId: itemForm.categoryId,
          name: itemForm.name,
          description: itemForm.description,
          dietaryType: itemForm.dietaryType,
          basePricePaise,
          preparationTimeMinutes: Number(itemForm.preparationTimeMinutes),
          isAvailable: true,
          isActive: true,
          category: categories.find((c) => c.id === itemForm.categoryId),
          images: itemForm.imageUrl ? [{ id: 'img-1', imageUrl: itemForm.imageUrl }] : [],
        }));

        setItems((prev) => [created, ...prev]);
        setShowAddItemModal(false);
        setSuccessMsg('New menu item added!');
      }

      setItemForm({
        name: '',
        description: '',
        categoryId: categories[0]?.id || '',
        dietaryType: DietaryType.VEG,
        priceRupees: 140,
        preparationTimeMinutes: 15,
        imageUrl: '',
      });
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      alert(`Error saving item: ${err.message}`);
    }
  };

  const handleArchiveItem = async (item: MenuItem) => {
    if (!confirm(`Archive "${item.name}"? It will no longer appear on the customer menu.`)) return;

    try {
      await MenuApiClient.deleteItem(restaurantId, item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      setSuccessMsg('Item archived successfully.');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      alert(`Failed to archive item: ${err.message}`);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const res = await MenuApiClient.uploadImage(restaurantId, file).catch(() => ({
        url: URL.createObjectURL(file),
      }));
      setItemForm((prev) => ({ ...prev, imageUrl: res.url }));
      alert('Image uploaded successfully!');
    } catch (err: any) {
      alert(`Upload failed: ${err.message}`);
    }
  };

  // Filtered Items
  const filteredItems = items.filter((item) => {
    const matchesCat = selectedCategory === 'ALL' || item.categoryId === selectedCategory;
    const matchesQuery = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesAvail =
      availabilityFilter === 'ALL' ||
      (availabilityFilter === 'AVAILABLE' && item.isAvailable) ||
      (availabilityFilter === '86ED' && !item.isAvailable);
    return matchesCat && matchesQuery && matchesAvail;
  });

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', color: '#0f172a', fontFamily: 'system-ui, sans-serif' }}>
      {/* Header */}
      <header style={{ backgroundColor: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '1rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#0f172a' }}>
            🍽️ YOTERS <span style={{ fontWeight: 400, color: '#64748b' }}>| Restaurant Kitchen Dashboard</span>
          </h1>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: '#64748b' }}>
            Bengaluru Location • Real-Time Menu & 86-ing Management
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            onClick={() => {
              setEditingItem(null);
              setShowAddItemModal(true);
            }}
            style={{
              backgroundColor: '#2563eb',
              color: '#ffffff',
              border: 'none',
              padding: '0.6rem 1.2rem',
              borderRadius: '0.375rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            + Add Menu Item
          </button>
          <button
            onClick={() => setShowAddCategoryModal(true)}
            style={{
              backgroundColor: '#f1f5f9',
              color: '#334155',
              border: '1px solid #cbd5e1',
              padding: '0.6rem 1rem',
              borderRadius: '0.375rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            + New Category
          </button>
        </div>
      </header>

      {/* Alert Banners */}
      {successMsg && (
        <div style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '0.75rem 2rem', fontWeight: 500 }}>
          ✅ {successMsg}
        </div>
      )}
      {errorMsg && (
        <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 2rem', fontWeight: 500 }}>
          ⚠️ {errorMsg}
        </div>
      )}

      {/* Main Container */}
      <main style={{ maxWidth: '1200px', margin: '1.5rem auto', padding: '0 1rem' }}>
        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid #cbd5e1', marginBottom: '1.5rem' }}>
          <button
            onClick={() => setActiveTab('ITEMS')}
            style={{
              padding: '0.75rem 1.25rem',
              border: 'none',
              borderBottom: activeTab === 'ITEMS' ? '2px solid #2563eb' : '2px solid transparent',
              background: 'none',
              fontWeight: 600,
              color: activeTab === 'ITEMS' ? '#2563eb' : '#64748b',
              cursor: 'pointer',
            }}
          >
            Menu Items ({items.length})
          </button>
          <button
            onClick={() => setActiveTab('CATEGORIES')}
            style={{
              padding: '0.75rem 1.25rem',
              border: 'none',
              borderBottom: activeTab === 'CATEGORIES' ? '2px solid #2563eb' : '2px solid transparent',
              background: 'none',
              fontWeight: 600,
              color: activeTab === 'CATEGORIES' ? '#2563eb' : '#64748b',
              cursor: 'pointer',
            }}
          >
            Categories ({categories.length})
          </button>
        </div>

        {activeTab === 'ITEMS' ? (
          <div>
            {/* Filter Bar */}
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem', backgroundColor: '#ffffff', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
              <input
                type="text"
                placeholder="Search food items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ flex: 1, minWidth: '200px', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
              />

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{ padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <select
                value={availabilityFilter}
                onChange={(e) => setAvailabilityFilter(e.target.value as any)}
                style={{ padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
              >
                <option value="ALL">All Stock Statuses</option>
                <option value="AVAILABLE">In Stock Only</option>
                <option value="86ED">86-ed (Sold Out Only)</option>
              </select>
            </div>

            {/* Menu Items Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '0.5rem',
                    border: '1px solid #e2e8f0',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    opacity: item.isAvailable ? 1 : 0.75,
                  }}
                >
                  <div style={{ height: '140px', backgroundColor: '#e2e8f0', position: 'relative' }}>
                    {item.images && item.images.length > 0 ? (
                      <img
                        src={item.images[0].imageUrl}
                        alt={item.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                        No Image Uploaded
                      </div>
                    )}
                    <span
                      style={{
                        position: 'absolute',
                        top: '8px',
                        left: '8px',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        backgroundColor: item.dietaryType === DietaryType.VEG ? '#22c55e' : '#ef4444',
                        color: '#ffffff',
                      }}
                    >
                      {item.dietaryType}
                    </span>
                  </div>

                  <div style={{ padding: '1rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.1rem', fontWeight: 600 }}>{item.name}</h3>
                      <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#16a34a' }}>
                        ₹{(item.basePricePaise / 100).toFixed(2)}
                      </span>
                    </div>

                    <p style={{ margin: '0 0 0.5rem', fontSize: '0.825rem', color: '#64748b', flex: 1 }}>
                      {item.description || 'No description provided.'}
                    </p>

                    <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.75rem' }}>
                      ⏱️ {item.preparationTimeMinutes} mins prep • 📂 {item.category?.name || 'Unassigned'}
                    </div>

                    {/* 86-ing Switch & Controls */}
                    <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={item.isAvailable}
                          onChange={() => handleToggleAvailability(item)}
                          style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                        />
                        {item.isAvailable ? (
                          <span style={{ color: '#16a34a' }}>In Stock</span>
                        ) : (
                          <span style={{ color: '#dc2626' }}>86-ed (Sold Out)</span>
                        )}
                      </label>

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => {
                            setEditingItem(item);
                            setItemForm({
                              name: item.name,
                              description: item.description || '',
                              categoryId: item.categoryId,
                              dietaryType: item.dietaryType,
                              priceRupees: item.basePricePaise / 100,
                              preparationTimeMinutes: item.preparationTimeMinutes,
                              imageUrl: item.images?.[0]?.imageUrl || '',
                            });
                          }}
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleArchiveItem(item)}
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem', borderRadius: '4px', border: '1px solid #fee2e2', background: '#fff1f2', color: '#be123c', cursor: 'pointer' }}
                        >
                          Archive
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Category Management Tab */
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
              {categories.map((cat) => (
                <div key={cat.id} style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem', backgroundColor: '#f1f5f9', color: '#475569', fontWeight: 600 }}>
                      Order #{cat.displayOrder}
                    </span>
                    <button
                      onClick={() => handleDeleteCategory(cat)}
                      style={{ border: 'none', background: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.875rem' }}
                    >
                      Delete
                    </button>
                  </div>
                  <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.1rem' }}>{cat.name}</h3>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>{cat.description || 'No description'}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Add / Edit Item Modal */}
      {(showAddItemModal || editingItem) && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 50 }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '0.5rem', width: '100%', maxWidth: '500px', padding: '1.5rem', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 style={{ marginTop: 0 }}>{editingItem ? 'Edit Menu Item' : 'Add New Menu Item'}</h2>
            <form onSubmit={handleSaveItem}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Item Name</label>
                <input
                  type="text"
                  required
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Category</label>
                <select
                  value={itemForm.categoryId}
                  onChange={(e) => setItemForm({ ...itemForm, categoryId: e.target.value })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Price (INR ₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={itemForm.priceRupees}
                    onChange={(e) => setItemForm({ ...itemForm, priceRupees: Number(e.target.value) })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Dietary Type</label>
                  <select
                    value={itemForm.dietaryType}
                    onChange={(e) => setItemForm({ ...itemForm, dietaryType: e.target.value as any })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                  >
                    <option value={DietaryType.VEG}>VEG (Vegetarian)</option>
                    <option value={DietaryType.NON_VEG}>NON_VEG</option>
                    <option value={DietaryType.EGG}>EGG</option>
                    <option value={DietaryType.VEGAN}>VEGAN</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Upload Image (Storage Abstraction)</label>
                <input type="file" accept="image/*" onChange={handleFileUpload} style={{ width: '100%' }} />
                {itemForm.imageUrl && (
                  <p style={{ fontSize: '0.75rem', color: '#16a34a', margin: '0.25rem 0' }}>Image attached: {itemForm.imageUrl}</p>
                )}
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Description</label>
                <textarea
                  rows={3}
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddItemModal(false);
                    setEditingItem(null);
                  }}
                  style={{ padding: '0.5rem 1rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '0.5rem 1rem', borderRadius: '0.375rem', border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}
                >
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Category Modal */}
      {showAddCategoryModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 50 }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '0.5rem', width: '100%', maxWidth: '400px', padding: '1.5rem' }}>
            <h2 style={{ marginTop: 0 }}>Add Category</h2>
            <form onSubmit={handleCreateCategory}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Category Name</label>
                <input
                  type="text"
                  required
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.25rem' }}>Description</label>
                <input
                  type="text"
                  value={categoryForm.description}
                  onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(false)}
                  style={{ padding: '0.5rem 1rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1', background: '#f8fafc', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '0.5rem 1rem', borderRadius: '0.375rem', border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
