import { db } from "@/server/db";
import { category, customerOrder, product, productVariant, sport } from "@/server/db/schema";

let counter = 0;

/** One product with one variant, enough to exercise the catalogue triggers. */
export async function createProduct({ price = "100.00", stock = 10 } = {}) {
  const n = ++counter;
  const [c] = await db
    .insert(category)
    .values({ name: `Category ${n}` })
    .returning();
  const [s] = await db
    .insert(sport)
    .values({ name: `Sport ${n}` })
    .returning();
  const [p] = await db
    .insert(product)
    .values({ name: `Product ${n}`, price, categoryId: c.categoryId, sportId: s.sportId })
    .returning();
  const [v] = await db
    .insert(productVariant)
    .values({ productId: p.productId, sku: `SKU-${n}`, size: "M", color: "Black", stockQuantity: stock })
    .returning();
  return { productId: p.productId, variantId: v.variantId, name: p.name };
}

export async function createOrder(customerId: number, statusCode: "PENDING" | "DELIVERED" | "CANCELLED" = "PENDING") {
  const [order] = await db
    .insert(customerOrder)
    .values({
      orderNumber: `T-${++counter}-${Date.now().toString(36)}`.slice(0, 20),
      customerId,
      statusCode,
      totalAmount: "50.00",
      deliveryStreet: "Hamra St",
      deliveryCity: "Beirut",
      deliveryPhone: "+961 1 000 000",
    })
    .returning();
  return order;
}
