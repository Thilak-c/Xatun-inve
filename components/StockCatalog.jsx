"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUp, Eye, EyeOff, Lock, Plus, Trash2 } from "lucide-react";
import { formatUpdatedTimestamp, slugify, sortSizes } from "@/lib/catalog-utils";
import {
  ManageCategoriesModal,
  UploadStockModal,
} from "@/components/AdminModals";

const CHUNK = 24;

function safeImageUrl(url) {
  if (typeof url !== "string") return "";
  if (!url.startsWith("/api/uploads/")) return "";
  if (/['"()\r\n\\]/.test(url)) return "";
  return encodeURI(url);
}

function ScrollTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 200);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll to top"
      className={`inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-full border-none bg-[#111] text-white shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-all duration-200 ease-out hover:bg-[#222] ${
        visible ? "h-9 w-9 scale-100 opacity-100" : "pointer-events-none h-9 w-0 scale-75 opacity-0"
      }`}
    >
      <ArrowUp className="h-4 w-4 shrink-0" />
    </button>
  );
}

function InlineFilterAdder({ open, placeholder, value, saving, onChange, onSubmit }) {
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${
        open ? "mt-2.5 grid-rows-[1fr] opacity-100" : "pointer-events-none mt-0 grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="overflow-hidden">
        <form onSubmit={onSubmit} className="flex gap-1.5 pt-0.5">
          <input
            type="text"
            tabIndex={open ? 0 : -1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="min-w-0 flex-1 rounded-lg border border-[#ddd] bg-[#fafafa] px-2.5 py-1.5 text-xs outline-none focus:border-[#111] focus:bg-white"
          />
          <button
            type="submit"
            tabIndex={open ? 0 : -1}
            disabled={saving || !value.trim()}
            className="cursor-pointer rounded-lg bg-[#111] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#222] disabled:opacity-45"
          >
            Add
          </button>
        </form>
      </div>
    </div>
  );
}

function CategoryView({ categorySlug, searchParams, isAdmin, onLock }) {
  const router = useRouter();
  const basePath = isAdmin ? "/admin" : "/";
  const endpoint = isAdmin
    ? `/api/admin/inventory?c=${encodeURIComponent(categorySlug)}`
    : `/api/inventory?c=${encodeURIComponent(categorySlug)}`;

  const [state, setState] = useState({
    endpoint: "",
    categories: [],
    items: [],
    lastUpdated: "",
    error: "",
  });

  const [selectedBrands, setSelectedBrands] = useState(() => new Set(searchParams.getAll("brand")));
  const [selectedSubs, setSelectedSubs] = useState(() => new Set(searchParams.getAll("sub")));
  const [selectedSizes, setSelectedSizes] = useState(() => new Set(searchParams.getAll("size")));

  const [panelOpen, setPanelOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(CHUNK);

  // Admin modal states
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingIds, setDeletingIds] = useState(() => new Set());
  const [addingFilterType, setAddingFilterType] = useState(null);
  const [newFilterValue, setNewFilterValue] = useState("");
  const [savingFilter, setSavingFilter] = useState(false);
  const [filterError, setFilterError] = useState("");
  const [actionError, setActionError] = useState("");

  const cardRefs = useRef(new Map());
  const prevRectsRef = useRef(new Map());

  const reloadData = useCallback(async () => {
    const res = await fetch(endpoint, isAdmin ? { cache: "no-store" } : undefined);
    if (res.status === 401 && isAdmin) {
      onLock?.();
      return;
    }
    if (!res.ok) throw new Error("Failed to load inventory");
    const data = await res.json();
    setState({
      endpoint,
      categories: data.categories || [],
      items: data.items || [],
      lastUpdated: data.lastUpdated || "",
      error: "",
    });
  }, [endpoint, isAdmin, onLock]);

  useEffect(() => {
    let active = true;
    fetch(endpoint, isAdmin ? { cache: "no-store" } : undefined)
      .then(async (res) => {
        if (res.status === 401 && isAdmin) {
          onLock?.();
          return null;
        }
        if (!res.ok) throw new Error("Failed to load inventory");
        return res.json();
      })
      .then((data) => {
        if (!active || !data) return;
        setState({
          endpoint,
          categories: data.categories || [],
          items: data.items || [],
          lastUpdated: data.lastUpdated || "",
          error: "",
        });
      })
      .catch(() => {
        if (!active) return;
        setState({
          endpoint,
          categories: [],
          items: [],
          lastUpdated: "",
          error: "Failed to load data. Please try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [endpoint, isAdmin, onLock]);

  const loading = state.endpoint !== endpoint;
  const { categories, items, lastUpdated, error } = state;

  const currentCategory = useMemo(
    () => categories.find((c) => c.slug === categorySlug) || null,
    [categories, categorySlug]
  );

  const syncUrl = (nextBrands, nextSubs, nextSizes) => {
    const params = new URLSearchParams();
    params.set("c", categorySlug);
    nextBrands.forEach((b) => params.append("brand", b));
    nextSubs.forEach((s) => params.append("sub", s));
    nextSizes.forEach((sz) => params.append("size", sz));
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  };

  const availableSubcategories = useMemo(() => {
    const map = new Map();
    (currentCategory?.subcategories || []).forEach((sub) => {
      map.set(slugify(sub), sub);
    });
    items.forEach((item) => {
      if (item.subcategory) {
        map.set(slugify(item.subcategory), item.subcategory);
      }
    });
    return [...map.entries()].map(([slug, name]) => ({ slug, name }));
  }, [currentCategory, items]);

  const availableSizes = useMemo(() => {
    const set = new Set();
    items.forEach((item) => {
      (item.sizes || []).forEach((s) => set.add(s));
    });
    return sortSizes([...set]);
  }, [items]);

  const availableBrands = useMemo(() => {
    const set = new Set();
    if (isAdmin) {
      (currentCategory?.brands || []).forEach((b) => set.add(b));
    }
    items.forEach((item) => {
      if (item.brand) set.add(item.brand);
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [currentCategory, items, isAdmin]);

  const handleAddFilterOption = async (e) => {
    e.preventDefault();
    const val = newFilterValue.trim();
    if (!val || !addingFilterType) return;

    setFilterError("");
    const valLower = val.toLowerCase();
    if (
      addingFilterType === "sub" &&
      availableSubcategories.some((s) => s.name.toLowerCase() === valLower)
    ) {
      setFilterError(`"${val}" already exists.`);
      return;
    }
    if (
      addingFilterType === "brand" &&
      availableBrands.some((b) => b.toLowerCase() === valLower)
    ) {
      setFilterError(`"${val}" already exists.`);
      return;
    }

    setSavingFilter(true);
    try {
      const payload =
        addingFilterType === "sub"
          ? {
              slug: categorySlug,
              subcategories: [
                ...(currentCategory?.subcategories || []),
                ...availableSubcategories.map((s) => s.name),
                val,
              ],
            }
          : {
              slug: categorySlug,
              brands: [...(currentCategory?.brands || []), ...availableBrands, val],
            };

      const res = await fetch("/api/admin/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onLock?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFilterError(data.error || "Failed to add option.");
        return;
      }
      await reloadData();
      setNewFilterValue("");
      setAddingFilterType(null);
    } catch {
      setFilterError("Failed to add option. Please try again.");
    } finally {
      setSavingFilter(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedBrands.size > 0 && !selectedBrands.has(item.brand)) {
        return false;
      }
      if (selectedSubs.size > 0 && !selectedSubs.has(slugify(item.subcategory || ""))) {
        return false;
      }
      if (selectedSizes.size > 0) {
        const itemSizes = item.sizes || [];
        if (!itemSizes.some((sz) => selectedSizes.has(sz))) return false;
      }
      return true;
    });
  }, [items, selectedBrands, selectedSubs, selectedSizes]);

  useEffect(() => {
    const onScroll = () => {
      if (window.innerHeight + window.scrollY > document.body.offsetHeight - 800) {
        setVisibleCount((prev) => (prev < filteredItems.length ? prev + CHUNK : prev));
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [filteredItems.length]);

  const toggleValue = (type, value) => {
    const nextBrands = new Set(selectedBrands);
    const nextSubs = new Set(selectedSubs);
    const nextSizes = new Set(selectedSizes);

    if (type === "brand") {
      nextBrands.has(value) ? nextBrands.delete(value) : nextBrands.add(value);
      setSelectedBrands(nextBrands);
    } else if (type === "sub") {
      nextSubs.has(value) ? nextSubs.delete(value) : nextSubs.add(value);
      setSelectedSubs(nextSubs);
    } else if (type === "size") {
      nextSizes.has(value) ? nextSizes.delete(value) : nextSizes.add(value);
      setSelectedSizes(nextSizes);
    }

    setVisibleCount(CHUNK);
    syncUrl(nextBrands, nextSubs, nextSizes);
  };

  const closePanel = useCallback(() => {
    setPanelOpen(false);
    setAddingFilterType(null);
    setNewFilterValue("");
    setFilterError("");
  }, []);

  const clearFilters = () => {
    const empty = new Set();
    setSelectedBrands(empty);
    setSelectedSubs(new Set());
    setSelectedSizes(new Set());
    setVisibleCount(CHUNK);
    syncUrl(empty, empty, empty);
    closePanel();
  };

  useEffect(() => {
    if (!confirmDeleteId) return;
    const onPointerDown = (e) => {
      if (!e.target?.closest?.("[data-delete-confirm]")) {
        setConfirmDeleteId(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setConfirmDeleteId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmDeleteId]);

  const handleToggleStock = async (e, item) => {
    e.stopPropagation();
    setActionError("");
    try {
      const res = await fetch(`/api/admin/inventory/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inStock: item.inStock === false }),
      });
      if (res.status === 401) {
        onLock?.();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error || "Failed to update visibility.");
        return;
      }
      await reloadData();
    } catch {
      setActionError("Network error while updating item.");
    }
  };

  const handleDeleteItem = async (e, id) => {
    e.stopPropagation();
    setConfirmDeleteId(null);
    setActionError("");
    setDeletingIds((prev) => new Set(prev).add(id));

    try {
      const [res] = await Promise.all([
        fetch(`/api/admin/inventory/${id}`, { method: "DELETE" }),
        new Promise((resolve) => setTimeout(resolve, 300)),
      ]);

      if (res.status === 401) {
        onLock?.();
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error || "Failed to delete item.");
        setDeletingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        return;
      }

      const snapshot = new Map();
      cardRefs.current.forEach((el, itemId) => {
        if (itemId !== id && el) {
          snapshot.set(itemId, el.getBoundingClientRect());
        }
      });
      prevRectsRef.current = snapshot;

      setState((prev) => ({
        ...prev,
        lastUpdated: data.lastUpdated || prev.lastUpdated,
        items: prev.items.filter((item) => item.id !== id),
      }));
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch {
      setActionError("Network error while deleting item.");
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  useLayoutEffect(() => {
    if (prevRectsRef.current.size === 0) return;
    const prevRects = prevRectsRef.current;
    prevRectsRef.current = new Map();

    const timers = [];
    cardRefs.current.forEach((el, itemId) => {
      if (!el) return;
      const prevRect = prevRects.get(itemId);
      if (!prevRect) {
        el.style.transition = "none";
        el.style.opacity = "0";
        el.getBoundingClientRect();
        el.style.transition = "opacity 400ms ease-out";
        el.style.opacity = "1";
        const timer = setTimeout(() => {
          el.style.transition = "";
          el.style.opacity = "";
        }, 420);
        timers.push(timer);
        return;
      }

      const nextRect = el.getBoundingClientRect();
      const dx = prevRect.left - nextRect.left;
      const dy = prevRect.top - nextRect.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        el.style.transition = "";
        el.style.transform = "";
        return;
      }

      el.style.transition = "none";
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      el.getBoundingClientRect();

      el.style.transition = "transform 500ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translate3d(0, 0, 0)";

      const timer = setTimeout(() => {
        el.style.transition = "";
        el.style.transform = "";
      }, 520);
      timers.push(timer);
    });

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [items]);

  const activeFilterCount = selectedBrands.size + selectedSubs.size + selectedSizes.size;
  const formattedUpdated = formatUpdatedTimestamp(lastUpdated);
  const visibleItems = filteredItems.slice(0, visibleCount);

  return (
    <div className="min-h-screen">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 px-3 pt-3 pb-1 text-[13px] text-[#666]">
        <button
          type="button"
          onClick={() => router.push(basePath)}
          className="cursor-pointer rounded-full px-3 py-1 text-xs font-medium text-[#111] transition hover:bg-[#efefef]"
        >
          ←{" "}
        </button>

        {formattedUpdated && (
          <div className="mx-auto text-center text-[15px] text-[#666] sm:mx-0">
            Last updated: <strong className="font-bold-woff2 text-[#111]">{formattedUpdated}</strong>
          </div>
        )}

        {isAdmin && onLock && (
          <button
            type="button"
            onClick={onLock}
            title="Lock admin"
            aria-label="Lock admin"
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#e5e5e5] bg-white px-3 py-1 text-xs font-semibold text-[#111] transition hover:bg-[#f0f0f0]"
          >
            <Lock className="h-3.5 w-3.5" /> Lock
          </button>
        )}
      </div>

      {isAdmin && actionError && (
        <div className="mx-auto mt-2 flex max-w-[1360px] items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError("")}
            className="cursor-pointer font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-14 text-center text-sm text-[#666]">Loading...</div>
      ) : error ? (
        <div className="py-14 text-center text-sm text-[#666]">{error}</div>
      ) : items.length === 0 ? (
        <div className="py-14 text-center text-sm text-[#666]">
          No stock available in this category yet.
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-14 text-center text-sm text-[#666]">
          No products match your filters.
        </div>
      ) : (
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-[10px] px-[10px] pt-[10px] pb-[100px] sm:grid-cols-3 lg:grid-cols-4">
          {visibleItems.map((item) => {
            const sortedCardSizes = sortSizes(item.sizes || []);
            const isHidden = item.inStock === false;
            const isDeleting = deletingIds.has(item.id);
            return (
              <div
                key={item.id}
                ref={(el) => {
                  if (el) cardRefs.current.set(item.id, el);
                  else cardRefs.current.delete(item.id);
                }}
                onContextMenu={(e) => e.preventDefault()}
                className={`relative aspect-square overflow-hidden bg-white transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_6px_18px_rgba(0,0,0,0.08)] ${
                  isDeleting ? "pointer-events-none scale-95 opacity-0" : "opacity-100"
                }`}
              >
                <div
                  className={`img-shield absolute inset-0 bg-cover bg-center transition-opacity ${
                    isAdmin && isHidden ? "opacity-50" : ""
                  }`}
                  style={{ backgroundImage: `url('${safeImageUrl(item.img)}')` }}
                />

                {isAdmin && isHidden && (
                  <span className="absolute top-2 left-2 z-10 rounded-full bg-black/80 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Hidden
                  </span>
                )}

                {isAdmin && (
                  <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => handleToggleStock(e, item)}
                      title={isHidden ? "Show on public stock" : "Hide from public stock"}
                      className="cursor-pointer rounded-full bg-white/95 p-2.5 text-[#111] shadow-md transition hover:bg-white"
                    >
                      {isHidden ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                    </button>
                    <button
                      type="button"
                      data-delete-confirm={item.id}
                      onClick={(e) => {
                        if (confirmDeleteId === item.id) {
                          handleDeleteItem(e, item.id);
                        } else {
                          e.stopPropagation();
                          setConfirmDeleteId(item.id);
                        }
                      }}
                      title={confirmDeleteId === item.id ? "Click again to confirm delete" : "Delete item"}
                      className={`inline-flex cursor-pointer items-center overflow-hidden rounded-full shadow-md transition-all duration-200 ease-out ${
                        confirmDeleteId === item.id
                          ? "bg-red-600 px-3.5 py-2.5 text-white hover:bg-red-700"
                          : "bg-white/95 p-2.5 text-red-600 hover:bg-red-50"
                      }`}
                    >
                      <Trash2 className="h-5 w-5 shrink-0" />
                      <span
                        className={`overflow-hidden whitespace-nowrap text-xs font-semibold transition-all duration-200 ease-out ${
                          confirmDeleteId === item.id
                            ? "ml-1.5 max-w-[70px] opacity-100"
                            : "ml-0 max-w-0 opacity-0"
                        }`}
                      >
                        Confirm
                      </span>
                    </button>
                  </div>
                )}

                {sortedCardSizes.length > 0 && (
                  <div className="absolute right-0 bottom-0 left-0 flex flex-wrap gap-1 bg-gradient-to-t from-black/65 to-transparent p-1.5">
                    {sortedCardSizes.map((sz) => (
                      <span
                        key={sz}
                        className="rounded-[6px] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#111]"
                      >
                        {sz}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setPanelOpen(true)}
        className="fixed bottom-[18px] left-[18px] z-50 cursor-pointer rounded-full border-none bg-[#111] px-[18px] py-[8px] text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition hover:bg-[#222]"
      >
        Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
      </button>

      <div className="fixed right-[18px] bottom-[18px] z-50 flex items-center gap-2">
        <ScrollTopButton />
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-none bg-[#111] px-[18px] py-[8px] text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition hover:bg-[#222]"
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        )}
      </div>

      <div
        onClick={closePanel}
        className={`fixed inset-0 z-[90] bg-black/40 transition-opacity duration-200 ${
          panelOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        className={`fixed top-0 z-[100] h-full w-[300px] overflow-auto bg-white px-4 pt-5 pb-16 shadow-[4px_0_20px_rgba(0,0,0,0.12)] transition-[left] duration-250 ease-out ${
          panelOpen ? "left-0" : "-left-[320px]"
        }`}
      >
        <div className="mb-4 flex items-center justify-between text-base font-semibold">
          <span>Filters</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={clearFilters}
              className="cursor-pointer rounded-lg  px-3 py-2 text-[13px] transition hover:bg-[#eaeaea]"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={closePanel}
              aria-label="Close filters"
              className="h-9 w-9 cursor-pointer rounded-lg text-lg transition hover:bg-[#eaeaea]"
            >
              ✕
            </button>
          </div>
        </div>

        {isAdmin && filterError && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {filterError}
          </div>
        )}

        {(availableSubcategories.length > 0 || isAdmin) && (
          <div className="mb-[22px]">
            <div className="mb-[10px] text-xs font-bold tracking-[0.5px] text-[#777] uppercase">
              Category
            </div>
            <div className="flex flex-wrap gap-[10px]">
              {availableSubcategories.map((sub) => {
                const active = selectedSubs.has(sub.slug);
                return (
                  <button
                    key={sub.slug}
                    type="button"
                    onClick={() => toggleValue("sub", sub.slug)}
                    className={`cursor-pointer whitespace-nowrap rounded-full border px-[14px] py-[7px] text-xs transition ${
                      active
                        ? "border-[#111] bg-[#111] text-white"
                        : "border-transparent bg-[#f3f3f3] text-[#111] hover:bg-[#e9e9e9]"
                    }`}
                  >
                    {sub.name}
                  </button>
                );
              })}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterError("");
                    setAddingFilterType(addingFilterType === "sub" ? null : "sub");
                    setNewFilterValue("");
                  }}
                  aria-label="Add category option"
                  className="inline-flex cursor-pointer items-center justify-center rounded-full border border-dashed border-[#bbb] bg-white px-[12px] py-[7px] text-xs font-semibold text-[#111] transition hover:border-[#111] hover:bg-[#f5f5f5]"
                >
                  <Plus
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      addingFilterType === "sub" ? "rotate-45" : ""
                    }`}
                  />
                </button>
              )}
            </div>
            {isAdmin && (
              <InlineFilterAdder
                open={addingFilterType === "sub"}
                placeholder="New category..."
                value={newFilterValue}
                saving={savingFilter}
                onChange={setNewFilterValue}
                onSubmit={handleAddFilterOption}
              />
            )}
          </div>
        )}

        {availableSizes.length > 0 && (
          <div className="mb-[22px]">
            <div className="mb-[10px] text-xs font-bold tracking-[0.5px] text-[#777] uppercase">
              SIZE
            </div>
            <div className="flex flex-wrap gap-[10px]">
              {availableSizes.map((sz) => {
                const active = selectedSizes.has(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => toggleValue("size", sz)}
                    className={`cursor-pointer whitespace-nowrap rounded-full border px-[14px] py-[7px] text-xs transition ${
                      active
                        ? "border-[#111] bg-[#111] text-white"
                        : "border-transparent bg-[#f3f3f3] text-[#111] hover:bg-[#e9e9e9]"
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(availableBrands.length > 0 || isAdmin) && (
          <div className="mb-[22px]">
            <div className="mb-[10px] text-xs font-bold tracking-[0.5px] text-[#777] uppercase">
              Brands
            </div>
            <div className="flex flex-wrap gap-[10px]">
              {availableBrands.map((brand) => {
                const active = selectedBrands.has(brand);
                return (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => toggleValue("brand", brand)}
                    className={`cursor-pointer whitespace-nowrap rounded-full border px-[14px] py-[7px] text-xs transition ${
                      active
                        ? "border-[#111] bg-[#111] text-white"
                        : "border-transparent bg-[#f3f3f3] text-[#111] hover:bg-[#e9e9e9]"
                    }`}
                  >
                    {brand}
                  </button>
                );
              })}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterError("");
                    setAddingFilterType(addingFilterType === "brand" ? null : "brand");
                    setNewFilterValue("");
                  }}
                  aria-label="Add brand option"
                  className="inline-flex cursor-pointer items-center justify-center rounded-full border border-dashed border-[#bbb] bg-white px-[12px] py-[7px] text-xs font-semibold text-[#111] transition hover:border-[#111] hover:bg-[#f5f5f5]"
                >
                  <Plus
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      addingFilterType === "brand" ? "rotate-45" : ""
                    }`}
                  />
                </button>
              )}
            </div>
            {isAdmin && (
              <InlineFilterAdder
                open={addingFilterType === "brand"}
                placeholder="e.g. Nike"
                value={newFilterValue}
                saving={savingFilter}
                onChange={setNewFilterValue}
                onSubmit={handleAddFilterOption}
              />
            )}
          </div>
        )}

        {!isAdmin &&
          availableSubcategories.length === 0 &&
          availableSizes.length === 0 &&
          availableBrands.length === 0 && (
            <p className="text-xs text-[#777]">No filters available for this category yet.</p>
          )}
      </aside>

      {isAdmin && showUploadModal && (
        <UploadStockModal
          categories={categories}
          defaultCategory={categorySlug}
          defaultSubcategory={
            selectedSubs.size === 1
              ? availableSubcategories.find((s) => selectedSubs.has(s.slug))?.name || ""
              : ""
          }
          defaultBrand={selectedBrands.size === 1 ? [...selectedBrands][0] || "" : ""}
          defaultSizes={[...selectedSizes]}
          onClose={() => setShowUploadModal(false)}
          onSuccess={reloadData}
          onAuthExpired={onLock}
        />
      )}
    </div>
  );
}

function CategoriesLanding({ isAdmin, onLock }) {
  const [state, setState] = useState({
    loaded: false,
    categories: [],
    error: "",
  });

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showCategoriesModal, setShowCategoriesModal] = useState(false);

  const categoriesEndpoint = isAdmin ? "/api/admin/categories" : "/api/categories";

  const reloadCategories = useCallback(async () => {
    const res = await fetch(categoriesEndpoint, isAdmin ? { cache: "no-store" } : undefined);
    if (res.status === 401 && isAdmin) {
      onLock?.();
      return;
    }
    if (!res.ok) throw new Error("Failed to load categories");
    const data = await res.json();
    setState({
      loaded: true,
      categories: data.categories || [],
      error: "",
    });
  }, [categoriesEndpoint, isAdmin, onLock]);

  useEffect(() => {
    let active = true;
    fetch(categoriesEndpoint, isAdmin ? { cache: "no-store" } : undefined)
      .then(async (res) => {
        if (res.status === 401 && isAdmin) {
          onLock?.();
          return null;
        }
        if (!res.ok) throw new Error("Failed to load categories");
        return res.json();
      })
      .then((data) => {
        if (!active || !data) return;
        setState({
          loaded: true,
          categories: data.categories || [],
          error: "",
        });
      })
      .catch(() => {
        if (!active) return;
        setState({
          loaded: true,
          categories: [],
          error: "Failed to load data. Please try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [categoriesEndpoint, isAdmin, onLock]);

  const basePath = isAdmin ? "/admin" : "/";

  return (
    <div className="min-h-screen pb-24">
      <div className="mx-auto flex max-w-[700px] items-center justify-between px-5 pt-8 pb-2">
        <h2 className="text-2xl font-bold tracking-tight text-[#111]">Categories</h2>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCategoriesModal(true)}
              className="cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#111] transition hover:bg-[#f0f0f0]"
            >
              + Categories
            </button>
            {onLock && (
              <button
                type="button"
                onClick={onLock}
                title="Lock admin"
                aria-label="Lock admin"
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#111] border border-[#e5e5e5] transition hover:bg-[#f0f0f0]"
              >
                <Lock className="h-3.5 w-3.5" /> Lock
              </button>
            )}
          </div>
        )}
      </div>

      {!state.loaded ? (
        <div className="py-12 text-center text-sm text-[#666]">Loading...</div>
      ) : state.error ? (
        <div className="py-12 text-center text-sm text-[#666]">{state.error}</div>
      ) : (
        <div className="mx-auto grid max-w-[700px] grid-cols-1 gap-4 p-5 md:grid-cols-2">
          {state.categories.map((cat) => (
            <Link
              key={cat.slug}
              href={`${basePath}?c=${encodeURIComponent(cat.slug)}`}
              className="block rounded-[14px] border border-[#e8e8e8] bg-white px-5 py-9 text-center font-semibold text-[#111] no-underline transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(0,0,0,0.06)]"
            >
              {cat.name}
            </Link>
          ))}
        </div>
      )}

      <div className="fixed right-[18px] bottom-[18px] z-50 flex items-center gap-2">
        <ScrollTopButton />
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-none bg-[#111] px-[18px] py-[8px] text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition hover:bg-[#222]"
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        )}
      </div>

      {isAdmin && showUploadModal && (
        <UploadStockModal
          categories={state.categories}
          defaultCategory=""
          onClose={() => setShowUploadModal(false)}
          onSuccess={reloadCategories}
          onAuthExpired={onLock}
        />
      )}

      {isAdmin && showCategoriesModal && (
        <ManageCategoriesModal
          categories={state.categories}
          onClose={() => setShowCategoriesModal(false)}
          onUpdated={reloadCategories}
          onAuthExpired={onLock}
        />
      )}
    </div>
  );
}

export default function StockCatalog({ isAdmin = false, onLock }) {
  const searchParams = useSearchParams();
  const categorySlug = searchParams.get("c") || "";

  if (!categorySlug) {
    return <CategoriesLanding isAdmin={isAdmin} onLock={onLock} />;
  }

  return (
    <CategoryView
      key={`${isAdmin ? "admin" : "public"}-${categorySlug}`}
      categorySlug={categorySlug}
      searchParams={searchParams}
      isAdmin={isAdmin}
      onLock={onLock}
    />
  );
}
