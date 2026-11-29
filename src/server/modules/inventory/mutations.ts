import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { type Actor, withActor } from "@/server/db";
import { productVariant } from "@/server/db/schema";

const maxStock = 2_147_483_647;
const stockReference = z.object({
  variantId: z.number().int().min(1).max(maxStock),
  expectedStock: z.number().int().min(0).max(maxStock),
});

export async function adjustStock(
  viewer: Actor,
  reference: z.input<typeof stockReference>,
  type: string,
  quantity: number,
): Promise<FormState> {
  const parsed = stockReference.safeParse(reference);
  if (!parsed.success) return { error: "Invalid stock adjustment." };
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxStock) {
    return { fieldErrors: { quantity: "Enter a positive whole number within the supported stock range." } };
  }
  if (type !== "increase" && type !== "decrease") return { fieldErrors: { type: "Choose Increase or Decrease." } };

  const { variantId, expectedStock } = parsed.data;
  return withActor(viewer, async (tx) => {
    const [variant] = await tx
      .select({ quantity: productVariant.stockQuantity })
      .from(productVariant)
      .where(eq(productVariant.variantId, variantId))
      .for("update");

    if (!variant) return { error: "Variant not found." };
    if (variant.quantity !== expectedStock) return { error: "Stock changed. Refresh the page before adjusting it." };

    const nextStock = variant.quantity + (type === "increase" ? quantity : -quantity);
    if (nextStock < 0) return { fieldErrors: { quantity: "The decrease exceeds the available stock." } };
    if (nextStock > maxStock) return { fieldErrors: { quantity: "The adjustment would exceed the maximum stock." } };

    await tx.update(productVariant).set({ stockQuantity: nextStock }).where(eq(productVariant.variantId, variantId));
    return { notice: "Stock updated." };
  });
}
