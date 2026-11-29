import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db";
import * as t from "@/server/db/schema";
import type { AccountStatus, OrderStatusCode } from "@/server/db/schema";

// Small insert helpers shared by the demo and Phase III data sets.

export type Person = { fullName: string; email: string; password: string; status?: AccountStatus };

async function addAccount(role: "CUSTOMER" | "EMPLOYEE" | "MANAGER", person: Person) {
  const [row] = await db
    .insert(t.account)
    .values({
      roleCode: role,
      fullName: person.fullName,
      email: person.email,
      status: person.status ?? "ACTIVE",
      passwordHash: await hashPassword(person.password),
    })
    .returning({ accountId: t.account.accountId });
  return row.accountId;
}

export async function addStaff(role: "EMPLOYEE" | "MANAGER", person: Person, createdBy?: number) {
  const id = await addAccount(role, person);
  await db.insert(t.staff).values({ staffId: id, createdBy });
  return id;
}

export type Address = { street: string; city: string; phone?: string; notes?: string | null };
export type CustomerSeed = Person & { phone?: string; addresses?: Address[] };

export async function addCustomer(person: CustomerSeed) {
  const id = await addAccount("CUSTOMER", person);
  await db.insert(t.customer).values({ customerId: id, phone: person.phone });
  if (person.addresses?.length) {
    await db
      .insert(t.address)
      .values(person.addresses.map((address, i) => ({ customerId: id, ...address, isDefault: i === 0 })));
  }
  return id;
}

export async function addCatalog(categories: string[], sports: string[]) {
  const categoryRows = await db
    .insert(t.category)
    .values(categories.map((name) => ({ name })))
    .returning();
  const sportRows = await db
    .insert(t.sport)
    .values(sports.map((name) => ({ name })))
    .returning();
  return {
    categoryId: (name: string) => categoryRows.find((row) => row.name === name)!.categoryId,
    sportId: (name: string) => sportRows.find((row) => row.name === name)!.sportId,
  };
}

export type Catalog = Awaited<ReturnType<typeof addCatalog>>;

type Variant = [size: string, color: string, stock: number, sku?: string];

export type ProductSeed = {
  name: string;
  brand?: string;
  gender?: (typeof t.genders)[number];
  category: string;
  sport: string;
  price: string;
  threshold?: number;
  description?: string;
  /** Photo in public/products, without the .jpg. */
  image?: string;
  variants: Variant[];
};

/** Inserts a product and its variants. Variants without their own SKU get `<skuPrefix>-01`, `-02`, and so on. */
export async function addProduct(item: ProductSeed, catalog: Catalog, skuPrefix: string) {
  const [created] = await db
    .insert(t.product)
    .values({
      name: item.name,
      brand: item.brand,
      gender: item.gender,
      description: item.description,
      imageUrl: item.image && `/products/${item.image}.jpg`,
      price: item.price,
      lowStockThreshold: item.threshold ?? 5,
      categoryId: catalog.categoryId(item.category),
      sportId: catalog.sportId(item.sport),
    })
    .returning({ productId: t.product.productId });

  const variants = await db
    .insert(t.productVariant)
    .values(
      item.variants.map(([size, color, stock, sku], i) => ({
        productId: created.productId,
        sku: sku ?? `${skuPrefix}-${String(i + 1).padStart(2, "0")}`,
        size,
        color,
        stockQuantity: stock,
      })),
    )
    .returning();

  return { productId: created.productId, price: item.price, variants };
}

export type ProductRow = Awaited<ReturnType<typeof addProduct>>;

export type OrderSeed = {
  orderNumber: string;
  customerId: number;
  status: OrderStatusCode;
  placedAt: Date;
  method: "COD" | "ONLINE_SIM";
  delivery: Address & { phone: string };
  lines: { variantId: number; quantity: number; unitPrice: string }[];
  handledBy: number;
};

const lifecycle: OrderStatusCode[] = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED"];

const statusPath = (status: OrderStatusCode): OrderStatusCode[] =>
  status === "CANCELLED" ? ["PENDING", "CANCELLED"] : lifecycle.slice(0, lifecycle.indexOf(status) + 1);

/** An order with its items, its status history and its payment. Stock levels are seeded as they stand after it. */
export async function addOrder(order: OrderSeed) {
  const total = order.lines.reduce((sum, line) => sum + Number(line.unitPrice) * line.quantity, 0).toFixed(2);

  const [created] = await db
    .insert(t.customerOrder)
    .values({
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      statusCode: order.status,
      orderDate: order.placedAt,
      totalAmount: total,
      deliveryStreet: order.delivery.street,
      deliveryCity: order.delivery.city,
      deliveryPhone: order.delivery.phone,
      deliveryNotes: order.delivery.notes,
    })
    .returning({ orderId: t.customerOrder.orderId });

  await db.insert(t.orderItem).values(order.lines.map((line) => ({ orderId: created.orderId, ...line })));
  await db.insert(t.orderStatusHistory).values(
    statusPath(order.status).map((status, step) => ({
      orderId: created.orderId,
      statusCode: status,
      changedBy: step === 0 ? order.customerId : order.handledBy,
      changedAt: new Date(order.placedAt.getTime() + step * 86_400_000),
      note: status === "CANCELLED" ? "Customer asked to cancel" : null,
    })),
  );

  const online = order.method === "ONLINE_SIM";
  await db.insert(t.payment).values({
    orderId: created.orderId,
    method: order.method,
    status: online || order.status === "DELIVERED" ? "PAID" : "PENDING",
    amount: total,
    transactionRef: online ? `SIM-${order.orderNumber}` : null,
    cardLast4: online ? "4242" : null,
  });

  return created.orderId;
}

export const line = (product: ProductRow, size: string, quantity: number) => {
  const variant = product.variants.find((v) => v.size === size) ?? product.variants[0];
  return { variantId: variant.variantId, quantity, unitPrice: product.price };
};
