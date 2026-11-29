"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import {
  deleteProduct,
  type GroupKind,
  saveGroup,
  saveProduct,
  saveVariant,
  setGroupActive,
  setProductActive,
  setThreshold,
  setVariantActive,
} from "@/server/modules/catalog/manage";
import { field, type FormState } from "@/lib/form-state";

// Every action checks MANAGE_CATALOG first, so a direct request from anyone else is
// refused with 403 and logged, even though the menu never shows them the page (FR-SYS-06).
const requireCatalogManager = () => requirePermission(Permission.ManageCatalog);

const whole = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);

const refresh = () => {
  revalidatePath("/office/products", "layout");
  revalidatePath("/shop", "layout");
};

function productInput(formData: FormData) {
  return {
    name: field(formData, "name"),
    categoryId: field(formData, "categoryId"),
    sportId: field(formData, "sportId"),
    price: field(formData, "price"),
    brand: field(formData, "brand"),
    gender: field(formData, "gender"),
    description: field(formData, "description"),
    imageUrl: field(formData, "imageUrl"),
    lowStockThreshold: field(formData, "lowStockThreshold"),
  };
}

/** Add product (FR-MGR-02) and edit product (FR-MGR-03) share one form. */
export async function saveProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireCatalogManager();
  const productId = whole(field(formData, "productId"));
  const input = productInput(formData);
  const isActive = field(formData, "isActive") === "on";

  const result = await saveProduct(viewer, productId, { ...input, isActive });
  if (!result.ok) {
    return {
      error: result.error ?? "Some details need fixing. Nothing was saved.",
      fieldErrors: result.fieldErrors,
      values: { ...input, isActive: isActive ? "on" : "" },
    };
  }

  refresh();
  redirect(`/office/products/${result.productId}?saved=${productId ? "product" : "created"}`);
}

/** The threshold card on the product page (FR-MGR-10). */
export async function setThresholdAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireCatalogManager();
  const productId = whole(field(formData, "productId"));
  if (productId === null) return { error: "We could not find that product." };

  const value = field(formData, "lowStockThreshold");
  const result = await setThreshold(viewer, productId, value);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values: { lowStockThreshold: value } };

  refresh();
  return { notice: `Saved. Sizes with ${value} or fewer left are now marked Low stock.` };
}

/** Activate, deactivate and delete buttons on the product page (FR-MGR-04). */
export async function productStatusAction(formData: FormData) {
  const viewer = await requireCatalogManager();
  const productId = whole(field(formData, "productId"));
  if (productId === null) redirect("/office/products");

  const intent = field(formData, "intent");
  if (intent === "delete") {
    const result = await deleteProduct(viewer, productId);
    refresh();
    if (!result.ok) redirect(`/office/products/${productId}?error=${encodeURIComponent(result.error ?? "")}`);
    redirect(`/office/products?deleted=${encodeURIComponent(result.name)}`);
  }

  const isActive = intent === "activate";
  const result = await setProductActive(viewer, productId, isActive);
  refresh();
  if (!result.ok) redirect(`/office/products/${productId}?error=${encodeURIComponent(result.error ?? "")}`);
  redirect(`/office/products/${productId}?saved=${isActive ? "activated" : "deactivated"}`);
}

/** Add a size and colour, or edit one (FR-MGR-05, FR-MGR-06). */
export async function saveVariantAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireCatalogManager();
  const productId = whole(field(formData, "productId"));
  if (productId === null) return { error: "We could not find that product." };
  const variantId = whole(field(formData, "variantId"));

  const input = {
    sku: field(formData, "sku"),
    size: field(formData, "size"),
    color: field(formData, "color"),
    stockQuantity: field(formData, "stockQuantity"),
  };
  const isActive = variantId === null ? true : field(formData, "isActive") === "on";
  const result = await saveVariant(viewer, productId, variantId, { ...input, isActive });
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values: input };

  refresh();
  redirect(`/office/products/${productId}?saved=${variantId ? "variant" : "variant-added"}#sizes`);
}

/** The on/off button on each size and colour row (FR-MGR-05). */
export async function variantStatusAction(formData: FormData) {
  const viewer = await requireCatalogManager();
  const productId = whole(field(formData, "productId"));
  const variantId = whole(field(formData, "variantId"));
  if (productId === null || variantId === null) redirect("/office/products");

  const isActive = field(formData, "intent") === "activate";
  const result = await setVariantActive(viewer, productId, variantId, isActive);
  refresh();
  if (!result.ok) redirect(`/office/products/${productId}?error=${encodeURIComponent(result.error ?? "")}#sizes`);
  redirect(`/office/products/${productId}?saved=${isActive ? "variant-on" : "variant-off"}#sizes`);
}

const groupPath = (kind: GroupKind) =>
  kind === "category" ? "/office/products/categories" : "/office/products/sports";
const kindOf = (formData: FormData): GroupKind => (field(formData, "kind") === "sport" ? "sport" : "category");

/** Create or rename a category (FR-MGR-24) or a sport (FR-MGR-25). */
export async function saveGroupAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireCatalogManager();
  const kind = kindOf(formData);
  const id = whole(field(formData, "id"));
  const name = field(formData, "name");

  const result = await saveGroup(viewer, kind, id, name);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values: { name } };

  refresh();
  redirect(`${groupPath(kind)}?saved=${id ? "renamed" : "created"}`);
}

/** The activate and deactivate buttons on the category and sport lists. */
export async function groupStatusAction(formData: FormData) {
  const viewer = await requireCatalogManager();
  const kind = kindOf(formData);
  const id = whole(field(formData, "id"));
  if (id === null) redirect(groupPath(kind));

  const isActive = field(formData, "intent") === "activate";
  const result = await setGroupActive(viewer, kind, id, isActive);
  refresh();
  if (!result.ok) redirect(`${groupPath(kind)}?error=${encodeURIComponent(result.error ?? "")}`);
  redirect(`${groupPath(kind)}?saved=${isActive ? "activated" : "deactivated"}`);
}
