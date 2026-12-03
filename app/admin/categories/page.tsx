"use client";

import { useEffect, useState } from "react";
import {
  ChevronRight,
  CornerDownRight,
  Download,
  Edit3,
  FolderTree,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { adminApi, type AdminCategoryTreeResponse } from "@/app/lib/admin-api";
import { getApiErrorMessage } from "@/app/lib/api";
import type { Category } from "@/app/lib/types";
import styles from "./Categories.module.css";

type StatusFilter = "all" | "active" | "draft";

interface CategoryFormState {
  id?: string;
  title: string;
  description: string;
  parentId: string;
  isActive: boolean;
  childCount: number;
}

const EMPTY_FORM: CategoryFormState = {
  title: "",
  description: "",
  parentId: "",
  isActive: false,
  childCount: 0,
};

const SEARCH_DEBOUNCE_MS = 350;
const GROUPS_PER_PAGE = 12;

function getParentId(category: Category) {
  if (!category.parent) return "";
  return typeof category.parent === "string" ? category.parent : category.parent._id;
}

function toFormState(category: Category): CategoryFormState {
  return {
    id: category._id,
    title: category.title,
    description: category.description || "",
    parentId: getParentId(category),
    isActive: category.isActive,
    childCount: category.childCount || 0,
  };
}

export default function AdminCategoriesPage() {
  const [result, setResult] = useState<AdminCategoryTreeResponse | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isEditing = Boolean(form.id);
  const canSubmit = form.title.trim().length >= 2 && !saving;
  const groups = result?.groups ?? [];
  const stats = result?.stats;
  const pages = result?.pagination.pages ?? 1;
  const total = result?.pagination.total ?? 0;
  const parentOptions = result?.rootCategories.filter((category) => category._id !== form.id) ?? [];
  const status = statusFilter === "all" ? undefined : statusFilter;

  const expandableGroupIds = groups
    .filter((group) => group.children.length > 0)
    .map((group) => group._id);
  const allExpanded =
    expandableGroupIds.length > 0 && expandableGroupIds.every((id) => expandedGroups.has(id));

  useEffect(() => {
    const nextSearch = search.trim();
    if (nextSearch === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(nextSearch);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [debouncedSearch, search]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await adminApi.listCategoryGroups({
          page,
          limit: GROUPS_PER_PAGE,
          search: debouncedSearch || undefined,
          status,
        });
        if (cancelled) return;
        setResult(data);

        // While searching, open every group that has subcategories so matches are visible
        if (debouncedSearch) {
          setExpandedGroups((current) => {
            const next = new Set(current);
            data.groups.forEach((group) => {
              if (group.children.length > 0) next.add(group._id);
            });
            return next;
          });
        }

        if (page > data.pagination.pages) setPage(data.pagination.pages);
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, "Could not load categories"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [debouncedSearch, page, revision, status]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const toggleAllGroups = () => {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (allExpanded) {
        expandableGroupIds.forEach((id) => next.delete(id));
      } else {
        expandableGroupIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectStatus = (nextStatus: StatusFilter) => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleExport = async () => {
    setExporting(true);
    setError("");
    try {
      await adminApi.exportCategories();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not download categories"));
    } finally {
      setExporting(false);
    }
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setError("");
    setSuccess("");
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        parentId: form.parentId || null,
        isActive: form.isActive,
      };

      if (form.id) {
        await adminApi.updateCategory(form.id, payload);
        setSuccess("Category updated");
      } else {
        await adminApi.createCategory(payload);
        setSuccess(form.isActive ? "Category published" : "Category saved as draft");
      }

      // Keep the parent open so the saved subcategory stays visible
      if (payload.parentId) {
        const parentId = payload.parentId;
        setExpandedGroups((current) => new Set(current).add(parentId));
      }

      setForm(EMPTY_FORM);
      setRevision((current) => current + 1);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not save category"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category: Category) => {
    const confirmed = window.confirm(`Delete "${category.title}"? This cannot be undone.`);
    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");
      await adminApi.deleteCategory(category._id);
      setSuccess("Category deleted");
      if (form.id === category._id) setForm(EMPTY_FORM);
      setRevision((current) => current + 1);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not delete category"));
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <p className={styles.eyebrow}>Product configuration</p>
          <h1 className={styles.title}>Categories</h1>
        </div>
        <span className={styles.summaryPill}>
          {stats?.active ?? 0} PUBLISHED / {stats?.total ?? 0} TOTAL
        </span>
      </div>

      <div className={styles.statsGrid}>
        <StatCard label="Total" value={stats?.total ?? 0} active={statusFilter === "all"} onClick={() => selectStatus("all")} />
        <StatCard label="Published" value={stats?.active ?? 0} active={statusFilter === "active"} onClick={() => selectStatus("active")} />
        <StatCard label="Draft" value={stats?.draft ?? 0} active={statusFilter === "draft"} onClick={() => selectStatus("draft")} />
        <button
          type="button"
          className={`${styles.statCard} ${styles.downloadCard}`}
          disabled={exporting}
          onClick={handleExport}
        >
          <span className={styles.statLabel}>{exporting ? "Preparing…" : "Download CSV"}</span>
          <Download size={19} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.contentGrid}>
        <section className={styles.formCard}>
          <div className={styles.formHeader}>
            <div>
              <h2 className={styles.cardTitle}>{isEditing ? "Edit category" : "Create category"}</h2>
              <p className={styles.cardSubtitle}>Use parent category only when creating a subcategory.</p>
            </div>
            {isEditing && (
              <button type="button" className={styles.iconBtn} onClick={resetForm} aria-label="Cancel edit">
                <X size={16} />
              </button>
            )}
          </div>

          <label className={styles.label} htmlFor="categoryTitle">
            Category title
          </label>
          <input
            id="categoryTitle"
            type="text"
            className={styles.input}
            placeholder="Bucket moulds"
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
          />

          <label className={styles.label} htmlFor="categoryDescription">
            Description
          </label>
          <textarea
            id="categoryDescription"
            className={styles.textarea}
            placeholder="Short internal description for this category"
            value={form.description}
            onChange={(event) =>
              setForm((current) => ({ ...current, description: event.target.value }))
            }
          />

          <label className={styles.label} htmlFor="parentCategory">
            Parent category
          </label>
          <select
            id="parentCategory"
            className={styles.input}
            value={form.parentId}
            disabled={Boolean(form.childCount)}
            onChange={(event) =>
              setForm((current) => ({ ...current, parentId: event.target.value }))
            }
          >
            <option value="">Root category</option>
            {form.parentId && !parentOptions.some((category) => category._id === form.parentId) && (
              <option value={form.parentId} disabled>Missing parent</option>
            )}
            {parentOptions.map((category) => (
              <option key={category._id} value={category._id}>
                {category.title}
              </option>
            ))}
          </select>
          {Boolean(form.childCount) && (
            <p className={styles.helpText}>Categories with subcategories must stay at root level.</p>
          )}

          <div className={styles.statusControl}>
            <button
              type="button"
              className={`${styles.statusBtn} ${!form.isActive ? styles.statusBtnActive : ""}`}
              onClick={() => setForm((current) => ({ ...current, isActive: false }))}
            >
              Save as draft
            </button>
            <button
              type="button"
              className={`${styles.statusBtn} ${form.isActive ? styles.statusBtnActive : ""}`}
              onClick={() => setForm((current) => ({ ...current, isActive: true }))}
            >
              Publish
            </button>
          </div>

          <button
            type="button"
            className={styles.primaryBtn}
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {saving ? "Saving..." : isEditing ? "Update category" : "Create category"}
          </button>
        </section>

        <section className={styles.listSection}>
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Search size={15} className={styles.searchIcon} />
              <input
                type="text"
                aria-label="Search categories"
                placeholder="Search categories..."
                className={styles.searchInput}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            {expandableGroupIds.length > 0 && (
              <button type="button" className={styles.ghostBtn} onClick={toggleAllGroups}>
                {allExpanded ? "Collapse all" : "Expand all"}
              </button>
            )}
            <button type="button" className={styles.newBtn} onClick={resetForm}>
              <Plus size={16} />
              New
            </button>
          </div>

          {error && <p className={styles.errorText}>{error}</p>}
          {success && <p className={styles.successText}>{success}</p>}

          <div className={styles.table}>
            <div className={styles.tableHead} aria-hidden="true">
              <span>Category</span>
              <span>Type</span>
              <span>Status</span>
              <span className={styles.headRight}>Actions</span>
            </div>

            {loading ? (
              <p className={styles.emptyText}>Loading categories...</p>
            ) : groups.length ? (
              groups.map(({ _id, parent, children }) => {
                const headingId = `category-group-${_id}`;
                const childListId = `category-children-${_id}`;
                const hasChildren = children.length > 0;
                const isOpen = hasChildren && expandedGroups.has(_id);

                return (
                  <section key={_id} className={styles.categoryGroup} aria-labelledby={headingId}>
                    {parent ? (
                      <CategoryRow
                        category={parent}
                        headingId={headingId}
                        editing={form.id === parent._id}
                        expandable={hasChildren}
                        expanded={isOpen}
                        controlsId={childListId}
                        visibleChildCount={children.length}
                        onToggle={() => toggleGroup(_id)}
                        onEdit={(category) => setForm(toFormState(category))}
                        onDelete={handleDelete}
                      />
                    ) : (
                      <div className={styles.missingParentRow}>
                        {hasChildren && (
                          <button
                            type="button"
                            className={`${styles.toggleBtn} ${isOpen ? styles.toggleBtnOpen : ""}`}
                            onClick={() => toggleGroup(_id)}
                            aria-expanded={isOpen}
                            aria-controls={childListId}
                            aria-label={isOpen ? "Hide subcategories" : "Show subcategories"}
                          >
                            <ChevronRight size={16} />
                          </button>
                        )}
                        <h3 id={headingId} className={styles.missingParent}>Missing parent</h3>
                      </div>
                    )}
                    {isOpen && (
                      <ul id={childListId} className={styles.childRows} aria-label="Subcategories">
                        {children.map((child) => (
                          <li key={child._id}>
                            <CategoryRow
                              category={child}
                              isSub
                              editing={form.id === child._id}
                              onEdit={(category) => setForm(toFormState(category))}
                              onDelete={handleDelete}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })
            ) : (
              <p className={styles.emptyText}>No categories found.</p>
            )}
          </div>

          <div className={styles.pagination}>
            <span className={styles.paginationMeta}>
              Page {page} of {pages} · {total} {total === 1 ? "category group" : "category groups"}
            </span>
            <div className={styles.paginationActions}>
              <button
                type="button"
                className={styles.pageBtn}
                disabled={loading || page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className={styles.pageBtn}
                disabled={loading || page >= pages}
                onClick={() => setPage((current) => Math.min(pages, current + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function CategoryRow({
  category,
  headingId,
  isSub = false,
  editing,
  expandable = false,
  expanded = false,
  controlsId,
  visibleChildCount,
  onToggle,
  onEdit,
  onDelete,
}: {
  category: Category;
  headingId?: string;
  isSub?: boolean;
  editing: boolean;
  expandable?: boolean;
  expanded?: boolean;
  controlsId?: string;
  visibleChildCount?: number;
  onToggle?: () => void;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
}) {
  const childCount = category.childCount ?? visibleChildCount ?? 0;
  const Heading = isSub ? "h4" : "h3";
  const subLabel = `${childCount} ${childCount === 1 ? "subcategory" : "subcategories"}`;

  return (
    <article className={`${styles.row} ${isSub ? styles.rowSub : ""} ${editing ? styles.rowEditing : ""}`}>
      <div className={styles.cellMain}>
        {!isSub &&
          (expandable ? (
            <button
              type="button"
              className={`${styles.toggleBtn} ${expanded ? styles.toggleBtnOpen : ""}`}
              onClick={onToggle}
              aria-expanded={expanded}
              aria-controls={controlsId}
              aria-label={`${expanded ? "Hide" : "Show"} subcategories of ${category.title}`}
            >
              <ChevronRight size={16} />
            </button>
          ) : (
            <span className={styles.toggleSpacer} aria-hidden="true" />
          ))}
        <div className={`${styles.categoryIcon} ${isSub ? styles.categoryIconSub : ""}`} aria-hidden="true">
          {isSub ? <CornerDownRight size={16} /> : <FolderTree size={16} />}
        </div>
        <div className={styles.categoryBody}>
          <Heading id={headingId} className={styles.categoryTitle}>{category.title}</Heading>
          {category.description && <p className={styles.description}>{category.description}</p>}
        </div>
      </div>

      <div className={styles.cellMeta}>
        <span className={`${styles.typeBadge} ${isSub ? styles.typeSub : styles.typeRoot}`}>
          {isSub ? "Sub" : "Root"}
        </span>
        {!isSub &&
          (expandable ? (
            <button
              type="button"
              className={styles.metaToggle}
              onClick={onToggle}
              aria-expanded={expanded}
              aria-controls={controlsId}
            >
              {subLabel}
            </button>
          ) : (
            <span className={styles.metaText}>{subLabel}</span>
          ))}
      </div>

      <div className={styles.cellStatus}>
        <span className={`${styles.statusPill} ${category.isActive ? styles.published : styles.draft}`}>
          {category.isActive ? "Published" : "Draft"}
        </span>
      </div>

      <div className={styles.cellActions}>
        <button
          type="button"
          className={styles.iconAction}
          onClick={() => onEdit(category)}
          aria-label={`Edit ${category.title}`}
          title="Edit"
        >
          <Edit3 size={14} />
          <span className={styles.actionText}>Edit</span>
        </button>
        <button
          type="button"
          className={`${styles.iconAction} ${styles.iconActionDanger}`}
          onClick={() => onDelete(category)}
          aria-label={`Delete ${category.title}`}
          title="Delete"
        >
          <Trash2 size={14} />
          <span className={styles.actionText}>Delete</span>
        </button>
      </div>
    </article>
  );
}

function StatCard({
  label,
  value,
  active,
  onClick,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`${styles.statCard} ${active ? styles.statCardActive : ""}`}
      onClick={onClick}
      aria-pressed={active}
    >
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue}>{value}</span>
    </button>
  );
}