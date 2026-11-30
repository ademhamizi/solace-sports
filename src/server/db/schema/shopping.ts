import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, primaryKey, timestamp, varchar } from "drizzle-orm/pg-core";
import { customer } from "./accounts";
import { product, productVariant, sport } from "./catalog";

const timestamptz = () => timestamp({ withTimezone: true });

export const address = pgTable(
  "address",
  {
    addressId: integer().primaryKey().generatedAlwaysAsIdentity(),
    customerId: integer()
      .notNull()
      .references(() => customer.customerId, { onDelete: "cascade" }),
    street: varchar({ length: 200 }).notNull(),
    city: varchar({ length: 100 }).notNull(),
    phone: varchar({ length: 20 }),
    notes: varchar({ length: 300 }),
    isDefault: boolean().notNull().default(false),
  },
  (t) => [index().on(t.customerId)],
);

export const cart = pgTable("cart", {
  cartId: integer().primaryKey().generatedAlwaysAsIdentity(),
  customerId: integer()
    .notNull()
    .unique()
    .references(() => customer.customerId, { onDelete: "cascade" }),
  updatedAt: timestamptz().notNull().defaultNow(),
});

export const cartItem = pgTable(
  "cart_item",
  {
    cartId: integer()
      .notNull()
      .references(() => cart.cartId, { onDelete: "cascade" }),
    variantId: integer()
      .notNull()
      .references(() => productVariant.variantId, { onDelete: "cascade" }),
    quantity: integer().notNull(),
    addedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.cartId, t.variantId] }),
    check("ck_cart_item_quantity", sql`${t.quantity} > 0`),
    index().on(t.variantId),
  ],
);

export const wishlistItem = pgTable(
  "wishlist_item",
  {
    customerId: integer()
      .notNull()
      .references(() => customer.customerId, { onDelete: "cascade" }),
    productId: integer()
      .notNull()
      .references(() => product.productId, { onDelete: "cascade" }),
    addedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.customerId, t.productId] }), index().on(t.productId)],
);

export const kit = pgTable(
  "kit",
  {
    kitId: integer().primaryKey().generatedAlwaysAsIdentity(),
    customerId: integer()
      .notNull()
      .references(() => customer.customerId, { onDelete: "cascade" }),
    sportId: integer().references(() => sport.sportId, { onDelete: "set null" }),
    name: varchar({ length: 80 }).notNull(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [index().on(t.customerId), index().on(t.sportId)],
);

/** One size and colour in a kit (FR-CUS-42, FR-CUS-43), so the whole kit can go to the cart as is. */
export const kitItem = pgTable(
  "kit_item",
  {
    kitId: integer()
      .notNull()
      .references(() => kit.kitId, { onDelete: "cascade" }),
    variantId: integer()
      .notNull()
      .references(() => productVariant.variantId, { onDelete: "cascade" }),
    quantity: integer().notNull().default(1),
    addedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.kitId, t.variantId] }),
    check("ck_kit_item_quantity", sql`${t.quantity} > 0`),
    index().on(t.variantId),
  ],
);
