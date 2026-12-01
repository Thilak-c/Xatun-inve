"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Plus, Trash2, Upload, X } from "lucide-react";
import { SIZE_PRESETS, sortSizes } from "@/lib/catalog-utils";

export function SizeSelector({ sizes, onChange }) {
  const [presetTab, setPresetTab] = useState("clothing");
  const [customSize, setCustomSize] = useState("");

  const toggleSize = (sz) => {
    const next = sizes.includes(sz) ? sizes.filter((s) => s !== sz) : [...sizes, sz];
    onChange(sortSizes(next));
  };

  const addCustomSizes = () => {
    const parts = customSize
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onChange(sortSizes([...sizes, ...parts]));
    setCustomSize("");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {Object.keys(SIZE_PRESETS).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setPresetTab(key)}
            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
              presetTab === key
                ? "bg-[#111] text-white"
                : "bg-[#f2f2f2] text-[#555] hover:bg-[#e7e7e7]"
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SIZE_PRESETS[presetTab].map((sz) => {
          const active = sizes.includes(sz);
          return (
            <button
              key={sz}
              type="button"
              onClick={() => toggleSize(sz)}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? "border-[#111] bg-[#111] text-white"
                  : "border-[#e2e2e2] bg-white text-[#111] hover:bg-[#f6f6f6]"
              }`}
            >
              {sz}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={customSize}
          onChange={(e) => setCustomSize(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustomSizes();
            }
          }}
          placeholder="Custom size (e.g. 42, 43 or Free Size)"
          className="flex-1 rounded-lg border border-[#ddd] bg-white px-3 py-1.5 text-sm outline-none focus:border-[#111]"
        />
        <button
          type="button"
          onClick={addCustomSizes}
          className="cursor-pointer rounded-lg border border-[#ddd] bg-[#f5f5f5] px-3 py-1.5 text-xs font-semibold text-[#111] hover:bg-[#eaeaea]"
        >
          Add
        </button>
      </div>

      {sizes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {sortSizes(sizes).map((sz) => (
            <span
              key={sz}
              className="inline-flex items-center gap-1 rounded-full bg-[#111] px-2.5 py-1 text-xs font-medium text-white"
            >
              {sz}
              <button
                type="button"
                onClick={() => toggleSize(sz)}
                aria-label={`Remove size ${sz}`}
                className="cursor-pointer rounded-full text-white/75 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const ALLOWED_EXT_RE = /\.(jpe?g|png|webp|gif|avif)$/i;
const ALLOWED_MIME_SET = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const MAX_BATCH_FILES = 15;
const MAX_FILE_BYTES = 8 * 1024 * 1024;

export function UploadStockModal({
  categories,
  defaultCategory,
  defaultSubcategory = "",
  defaultBrand = "",
  defaultSizes = [],
  onClose,
  onSuccess,
  onAuthExpired,
}) {
  const fileInputRef = useRef(null);
  const [pendingUploads, setPendingUploads] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(
    defaultCategory || categories[0]?.slug || ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const targetCategory = defaultCategory || selectedCategory || categories[0]?.slug || "";

  const handleClose = useCallback(() => {
    setPendingUploads((prev) => {
      prev.forEach((u) => URL.revokeObjectURL(u.url));
      return [];
    });
    onClose();
  }, [onClose]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClose]);

  const addFiles = (fileList) => {
    const incomingFiles = Array.from(fileList || []);
    if (incomingFiles.length === 0) return;

    const valid = [];
    let rejectedType = 0;
    let rejectedSize = 0;

    for (const file of incomingFiles) {
      const mimeOk = ALLOWED_MIME_SET.has((file.type || "").toLowerCase());
      const extOk = ALLOWED_EXT_RE.test(file.name || "");
      if (!mimeOk && !extOk) {
        rejectedType++;
        continue;
      }
      if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        rejectedSize++;
        continue;
      }
      valid.push(file);
    }

    const messages = [];
    if (rejectedType > 0) {
      messages.push("Only JPG, PNG, WebP, GIF, or AVIF images are supported.");
    }
    if (rejectedSize > 0) {
      messages.push("Each image must be between 1 byte and 8 MB.");
    }

    setPendingUploads((prev) => {
      const existingKeys = new Set(
        prev.map((u) => `${u.file.name}:${u.file.size}:${u.file.lastModified}`)
      );
      const uniqueNew = valid.filter((f) => {
        const key = `${f.name}:${f.size}:${f.lastModified}`;
        if (existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      });
      const availableSlots = Math.max(0, MAX_BATCH_FILES - prev.length);
      if (uniqueNew.length > availableSlots) {
        messages.push(`Maximum ${MAX_BATCH_FILES} photos per upload.`);
      }
      const accepted = uniqueNew.slice(0, availableSlots).map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        url: URL.createObjectURL(file),
      }));
      return [...prev, ...accepted];
    });

    setError(messages.join(" "));
  };

  const removePendingUpload = (id) => {
    setPendingUploads((prev) => {
      const target = prev.find((u) => u.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((u) => u.id !== id);
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pendingUploads.length === 0) {
      setError("Please select at least one photo.");
      return;
    }
    if (!targetCategory) {
      setError("Please select a category first.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const formData = new FormData();
      pendingUploads.forEach((entry) => formData.append("photos", entry.file));
      formData.append("category", targetCategory);
      formData.append("subcategory", defaultSubcategory.trim());
      formData.append("brand", defaultBrand.trim());
      formData.append("sizes", JSON.stringify(sortSizes(defaultSizes)));
      formData.append("inStock", "true");

      const res = await fetch("/api/admin/inventory", { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Upload failed");

      pendingUploads.forEach((u) => URL.revokeObjectURL(u.url));
      await onSuccess(data.items?.length || pendingUploads.length);
      onClose();
    } catch (err) {
      setError(err.message || "Upload failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-auto rounded-2xl bg-white p-5 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#111]">Add Stock Photos</h3>
            {(defaultSubcategory || defaultBrand || defaultSizes.length > 0) && (
              <p className="mt-0.5 text-xs text-[#666]">
                {[defaultSubcategory, defaultBrand, ...sortSizes(defaultSizes)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer rounded-lg border border-[#e5e5e5] p-1.5 hover:bg-[#f5f5f5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!defaultCategory && categories.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#555]">Category</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full rounded-lg border border-[#ddd] bg-white px-3 py-2 text-sm outline-none focus:border-[#111]"
              >
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
              dragActive
                ? "border-[#111] bg-[#f3f3f3]"
                : "border-[#d8d8d8] bg-[#fafafa] hover:border-[#999]"
            }`}
          >
            <ImagePlus className="mb-2 h-7 w-7 text-[#666]" />
            <p className="text-sm font-semibold text-[#111]">Click or drag & drop photos</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              multiple
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />
          </div>

          {pendingUploads.length > 0 && (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {pendingUploads.map((entry) => (
                <div
                  key={entry.id}
                  className="relative aspect-square overflow-hidden rounded-lg border border-[#e5e5e5] bg-white"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={entry.url}
                    alt={entry.file.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePendingUpload(entry.id)}
                    className="absolute top-1 right-1 cursor-pointer rounded-full bg-black/75 p-1 text-white hover:bg-black"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || pendingUploads.length === 0}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#111] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#222] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Upload className="h-4 w-4" />
            {submitting
              ? "Uploading..."
              : pendingUploads.length > 1
                ? `Upload ${pendingUploads.length} Products`
                : "Upload"}
          </button>
        </form>
      </div>
    </div>
  );
}

export function EditStockModal({
  item,
  categories,
  existingBrands = [],
  onClose,
  onSuccess,
}) {
  const [editUpload, setEditUpload] = useState(null);
  const [category, setCategory] = useState(item.category);
  const [subcategory, setSubcategory] = useState(item.subcategory || "");
  const [brand, setBrand] = useState(item.brand || "");
  const [sizes, setSizes] = useState(item.sizes || []);
  const [inStock, setInStock] = useState(item.inStock !== false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const currentCatObj = useMemo(
    () => categories.find((c) => c.slug === category) || null,
    [categories, category]
  );

  const handleClose = () => {
    if (editUpload?.url) URL.revokeObjectURL(editUpload.url);
    onClose();
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const formData = new FormData();
      if (editUpload?.file) formData.append("photo", editUpload.file);
      formData.append("category", category);
      formData.append("subcategory", subcategory.trim());
      formData.append("brand", brand.trim());
      formData.append("sizes", JSON.stringify(sizes));
      formData.append("inStock", String(inStock));

      const res = await fetch(`/api/admin/inventory/${item.id}`, {
        method: "PATCH",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      if (editUpload?.url) URL.revokeObjectURL(editUpload.url);
      await onSuccess();
      onClose();
    } catch (err) {
      setError(err.message || "Update failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/inventory/${item.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      if (editUpload?.url) URL.revokeObjectURL(editUpload.url);
      await onSuccess();
      onClose();
    } catch (err) {
      setError(err.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-[#111]">Edit Item</h3>
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer rounded-lg border border-[#e5e5e5] p-1.5 hover:bg-[#f5f5f5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={editUpload?.url || item.img}
              alt="Item preview"
              className="h-24 w-24 rounded-xl border border-[#e5e5e5] object-cover"
            />
            <label className="cursor-pointer rounded-lg border border-[#ddd] bg-[#fafafa] px-3 py-2 text-xs font-semibold hover:bg-[#f0f0f0]">
              Replace Photo
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (editUpload?.url) URL.revokeObjectURL(editUpload.url);
                  setEditUpload(file ? { file, url: URL.createObjectURL(file) } : null);
                }}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#555]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#ddd] bg-white px-3 py-2 text-sm outline-none focus:border-[#111]"
              >
                {categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#555]">Subcategory</label>
              <input
                type="text"
                list="modal-edit-subcategories"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full rounded-lg border border-[#ddd] bg-white px-3 py-2 text-sm outline-none focus:border-[#111]"
              />
              <datalist id="modal-edit-subcategories">
                {(currentCatObj?.subcategories || []).map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#555]">Brand</label>
              <input
                type="text"
                list="modal-edit-brands"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full rounded-lg border border-[#ddd] bg-white px-3 py-2 text-sm outline-none focus:border-[#111]"
              />
              <datalist id="modal-edit-brands">
                {existingBrands.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#555]">Sizes</label>
            <SizeSelector sizes={sizes} onChange={setSizes} />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#333]">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => setInStock(e.target.checked)}
              className="h-4 w-4 accent-[#111]"
            />
            Visible on public stock page
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#efefef] pt-4">
            {confirmDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-45"
              >
                <Trash2 className="h-4 w-4" />
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="cursor-pointer rounded-lg border border-[#ddd] bg-white px-4 py-2 text-sm font-medium hover:bg-[#f5f5f5]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="cursor-pointer rounded-lg bg-[#111] px-4 py-2 text-sm font-semibold text-white hover:bg-[#222] disabled:opacity-45"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ManageCategoriesModal({ categories, onClose, onUpdated, onAuthExpired }) {
  const [name, setName] = useState("");
  const [subs, setSubs] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      const subcategories = subs
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), subcategories }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Failed to add category");
      setName("");
      setSubs("");
      await onUpdated();
    } catch (err) {
      setError(err.message || "Failed to add category");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slug) => {
    setError("");
    try {
      const res = await fetch(`/api/admin/categories?slug=${encodeURIComponent(slug)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onAuthExpired?.();
        return;
      }
      if (!res.ok) throw new Error(data.error || "Failed to delete category");
      await onUpdated();
    } catch (err) {
      setError(err.message || "Cannot delete category (must have 0 items)");
    }
  };

  return (
    <div className="fixed inset-0 z-[120] overflow-auto bg-[#f6f6f6] px-5 pt-8 pb-16">
      <div className="mx-auto max-w-[700px]">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to categories"
              className="cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium text-[#111]"
            >
              ←
            </button>
            <h2 className="text-2xl font-bold tracking-tight text-[#111]">Categories</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded-lg  p-2 transition hover:bg-[#f0f0f0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-[14px] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {error}
          </div>
        )}

        <form
          onSubmit={handleAdd}
          className="mb-6 space-y-3 rounded-[14px] border border-[#e8e8e8] bg-white p-5"
        >
          <div className="text-xs font-semibold text-[#555]">New Category</div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category name"
            className="w-full rounded-lg border border-[#ddd] bg-[#fafafa] px-3 py-2 text-sm outline-none focus:border-[#111] focus:bg-white"
          />
          <input
            type="text"
            value={subs}
            onChange={(e) => setSubs(e.target.value)}
            placeholder="Subcategories comma-separated (optional)"
            className="w-full rounded-lg border border-[#ddd] bg-[#fafafa] px-3 py-2 text-sm outline-none focus:border-[#111] focus:bg-white"
          />
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#111] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#222] disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" /> Add Category
          </button>
        </form>

        <div className="space-y-3">
          {categories.map((cat) => (
            <div
              key={cat.slug}
              className="flex items-center justify-between rounded-[14px] border border-[#e8e8e8] bg-white px-5 py-4"
            >
              <div>
                <div className="text-sm font-semibold text-[#111]">{cat.name}</div>
                {cat.subcategories?.length > 0 && (
                  <div className="mt-0.5 text-xs text-[#666]">
                    Subs: {cat.subcategories.join(", ")}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDelete(cat.slug)}
                title="Delete category (only if empty)"
                className="cursor-pointer rounded-lg border border-[#e5e5e5] bg-white p-2 text-red-600 transition hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
