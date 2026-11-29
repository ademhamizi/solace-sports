const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "80.00" from the database becomes "$80.00". */
export const formatPrice = (amount: string | number) => usd.format(Number(amount));
