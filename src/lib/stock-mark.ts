export type StockMark = "OUT" | "LOW" | "IN";

/**
 * The stock mark of one size and colour (FR-MGR-09, FR-EMP-25): Out of stock at zero,
 * Low stock from one up to the product's threshold, In stock above it.
 */
export function stockMark(quantity: number, threshold: number): StockMark {
  if (quantity <= 0) return "OUT";
  if (quantity <= threshold) return "LOW";
  return "IN";
}

export const stockMarkLabels: Record<StockMark, string> = {
  OUT: "Out of stock",
  LOW: "Low stock",
  IN: "In stock",
};
