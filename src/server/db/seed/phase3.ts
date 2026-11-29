// The test data of Phase III, Appendix F (Table 14), so the Chapter IX test cases can run as written.
// Appendix F gives no password for a few accounts. Those use the two defaults below.
import { addCatalog, addCustomer, addOrder, addProduct, addStaff, line } from "./loaders";

export const DEFAULT_CUSTOMER_PASSWORD = "Solace-Test-2026";
export const DEFAULT_STAFF_PASSWORD = "Solace-Test-Staff-2026";

const beirut = (day: string) => new Date(`${day}T10:00:00+02:00`);

export async function seedPhase3() {
  const catalog = await addCatalog(
    ["Footwear", "Clothing", "Equipment", "Accessories"],
    ["Running", "Football", "Tennis", "Yoga", "Basketball", "Gym"],
  );

  // Section IX.A, FR-CUS-01 to FR-CUS-35
  const customer1 = await addCustomer({
    fullName: "Customer One",
    email: "customer1@test.com",
    password: "RunFast2026",
    phone: "71 123 456",
    addresses: [
      { street: "Hamra Street", city: "Beirut", phone: "71 123 456" },
      { street: "Main Street", city: "Jounieh", phone: "03 456 789" },
    ],
  });
  await addCustomer({ fullName: "Customer Two", email: "customer2@test.com", password: "RunFast2027" });
  const employee1 = await addStaff("EMPLOYEE", {
    fullName: "Employee One",
    email: "employee1@solace.com",
    password: "Solace-Staff-2026",
  });

  const runningShoes = await addProduct(
    {
      name: "Running shoes",
      image: "running-shoe",
      brand: "Nike",
      gender: "MEN",
      category: "Footwear",
      sport: "Running",
      price: "80.00",
      variants: [["42", "Black", 10]],
    },
    catalog,
    "RS",
  );
  await addProduct(
    {
      name: "Football",
      image: "football",
      brand: "Adidas",
      category: "Equipment",
      sport: "Football",
      price: "25.00",
      variants: [["5", "White", 3]],
    },
    catalog,
    "FB",
  );
  await addProduct(
    {
      name: "Tennis racket",
      image: "tennis-racket",
      brand: "Wilson",
      category: "Equipment",
      sport: "Tennis",
      price: "120.00",
      variants: [["One size", "Blue", 0]],
    },
    catalog,
    "TR",
  );

  await addOrder({
    orderNumber: "1001",
    customerId: customer1,
    status: "PENDING",
    placedAt: beirut("2026-11-02"),
    method: "COD",
    delivery: { street: "Hamra Street", city: "Beirut", phone: "71 123 456" },
    lines: [line(runningShoes, "42", 1)],
    handledBy: employee1,
  });

  // Standard test data, Sections IX.B and IX.C
  const maya = await addStaff("MANAGER", {
    fullName: "Maya Haddad",
    email: "maya.haddad@solacesports.test",
    password: "Red-Stadium-Lights-44",
  });
  const rana = await addStaff(
    "EMPLOYEE",
    { fullName: "Rana Khoury", email: "rana.khoury@solacesports.test", password: "GreenTrack-Shoes-26" },
    maya,
  );
  await addStaff(
    "EMPLOYEE",
    { fullName: "Omar Saleh", email: "omar.saleh@solacesports.test", password: DEFAULT_STAFF_PASSWORD },
    maya,
  );
  await addStaff(
    "EMPLOYEE",
    {
      fullName: "Ziad Mansour",
      email: "ziad.mansour@solacesports.test",
      password: DEFAULT_STAFF_PASSWORD,
      status: "DISABLED",
    },
    maya,
  );

  // Appendix F gives no address for Lina and Nour, so theirs are placeholders.
  const karimHome = { street: "12 Main Street", city: "Beirut", phone: "03 123 456" };
  const linaHome = { street: "Mar Mikhael Street", city: "Beirut", phone: "71 000 001" };
  const nourHome = { street: "Old Souk Road", city: "Byblos", phone: "71 000 002" };
  const karim = await addCustomer({
    fullName: "Karim Nassar",
    email: "karim.nassar@example.com",
    password: DEFAULT_CUSTOMER_PASSWORD,
    phone: karimHome.phone,
    addresses: [karimHome],
  });
  const lina = await addCustomer({
    fullName: "Lina Fares",
    email: "lina.fares@example.com",
    password: DEFAULT_CUSTOMER_PASSWORD,
    phone: linaHome.phone,
    addresses: [linaHome],
  });
  const nour = await addCustomer({
    fullName: "Nour Khalil",
    email: "nour.khalil@example.com",
    password: DEFAULT_CUSTOMER_PASSWORD,
    phone: nourHome.phone,
    addresses: [nourHome],
  });

  const shoeX1 = await addProduct(
    {
      name: "Running Shoe X1",
      image: "running-shoe",
      category: "Footwear",
      sport: "Running",
      price: "60.00",
      variants: [
        ["40", "Black", 6, "RS-X1-40-BLK"],
        ["41", "Black", 5, "RS-X1-41-BLK"],
        ["42", "Black", 4, "RS-X1-42-BLK"],
        ["43", "Black", 0, "RS-X1-43-BLK"],
        ["44", "Black", 12, "RS-X1-44-BLK"],
      ],
    },
    catalog,
    "RS-X1",
  );
  const socks = await addProduct(
    {
      name: "Sports Socks",
      image: "socks",
      category: "Accessories",
      sport: "Running",
      price: "25.00",
      variants: [["M", "White", 30, "SS-M-WHT"]],
    },
    catalog,
    "SS",
  );
  const mat = await addProduct(
    {
      name: "Yoga Mat",
      image: "yoga-mat",
      category: "Equipment",
      sport: "Yoga",
      price: "40.00",
      variants: [["One size", "Purple", 20, "YM-OS-PUR"]],
    },
    catalog,
    "YM",
  );

  const standardOrders = [
    {
      number: "SO-2001",
      status: "PENDING",
      day: "2026-11-03",
      who: karim,
      home: karimHome,
      method: "COD",
      lines: [line(shoeX1, "42", 1), line(socks, "M", 1)],
    },
    {
      number: "SO-2002",
      status: "PENDING",
      day: "2026-11-05",
      who: lina,
      home: linaHome,
      method: "ONLINE_SIM",
      lines: [line(mat, "One size", 1)],
    },
    {
      number: "SO-2003",
      status: "PROCESSING",
      day: "2026-11-04",
      who: karim,
      home: karimHome,
      method: "COD",
      lines: [line(shoeX1, "44", 2)],
    },
    {
      number: "SO-2004",
      status: "SHIPPED",
      day: "2026-11-02",
      who: lina,
      home: linaHome,
      method: "COD",
      lines: [line(socks, "M", 2)],
    },
    {
      number: "SO-2005",
      status: "DELIVERED",
      day: "2026-11-01",
      who: karim,
      home: karimHome,
      method: "COD",
      lines: [line(mat, "One size", 1)],
    },
    {
      number: "SO-2006",
      status: "CANCELLED",
      day: "2026-11-01",
      who: lina,
      home: linaHome,
      method: "COD",
      lines: [line(shoeX1, "40", 1)],
    },
    {
      number: "SO-2007",
      status: "SHIPPED",
      day: "2026-11-02",
      who: nour,
      home: nourHome,
      method: "ONLINE_SIM",
      lines: [line(shoeX1, "44", 1)],
    },
  ] as const;

  for (const order of standardOrders) {
    await addOrder({
      orderNumber: order.number,
      customerId: order.who,
      status: order.status,
      placedAt: beirut(order.day),
      method: order.method,
      delivery: order.home,
      lines: [...order.lines],
      handledBy: rana,
    });
  }

  // Baseline test data, Section IX.A (FR-CUS-36 to 57) and Sections IX.D and IX.E. No products or orders.
  const baselineCustomers: [number, string][] = [
    [1, "Blue-Harbor-2026"],
    [2, "Cedar-Field-2026"],
    [3, "Maple-Road-2026"],
    [5, DEFAULT_CUSTOMER_PASSWORD],
    [6, DEFAULT_CUSTOMER_PASSWORD],
    [7, "Desert-Rose-2026"],
    [8, "Night-Train-2026"],
    [9, "Coral-Step-2026"],
  ];
  for (const [n, password] of baselineCustomers) {
    await addCustomer({ fullName: `Customer ${n}`, email: `customer${n}@example.com`, password });
  }

  const manager1 = await addStaff("MANAGER", {
    fullName: "Manager One",
    email: "manager1@example.com",
    password: "Silver-Cedar-Window-7",
  });
  const baselineStaff: [number, string][] = [
    [1, "Quiet-River-Stone-81"],
    [2, DEFAULT_STAFF_PASSWORD],
    [3, DEFAULT_STAFF_PASSWORD],
  ];
  for (const [n, password] of baselineStaff) {
    await addStaff("EMPLOYEE", { fullName: `Employee ${n}`, email: `employee${n}@example.com`, password }, manager1);
  }
}
