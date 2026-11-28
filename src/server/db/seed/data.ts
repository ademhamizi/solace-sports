// Demo data for development and the Phase IV presentation. Every password here is a test value.

export const people = {
  manager: { fullName: "Nadine Khalil", email: "manager@solace.test", password: "Manager-Solace-2026" },
  employees: [
    { fullName: "Rana Saliba", email: "rana@solace.test", password: "Employee-Solace-2026" },
    { fullName: "Omar Fares", email: "omar@solace.test", password: "Employee-Solace-2026" },
  ],
  customers: [
    {
      fullName: "Maya Haddad",
      email: "maya@solace.test",
      password: "RunFast2026",
      phone: "+961 3 214 778",
      address: { street: "Hamra St, Bldg 12", city: "Beirut", notes: "3rd floor" },
    },
    {
      fullName: "Karim Nassar",
      email: "karim@solace.test",
      password: "RunFast2026",
      phone: "+961 70 551 902",
      address: { street: "Main Rd, Kaslik", city: "Jounieh", notes: null },
    },
    {
      fullName: "Lea Aoun",
      email: "lea@solace.test",
      password: "RunFast2026",
      phone: "+961 71 330 415",
      address: { street: "Al Mina Corniche", city: "Tripoli", notes: "Call on arrival" },
    },
  ],
};

export const categories = ["Footwear", "Apparel", "Equipment", "Protection", "Bags & Accessories"];
export const sports = ["Football", "Basketball", "Tennis", "Padel", "Running", "Swimming", "Fitness"];

type Variant = [size: string, color: string, stock: number];

export type ProductSeed = {
  name: string;
  category: string;
  sport: string;
  price: string;
  threshold?: number;
  description: string;
  variants: Variant[];
};

export const products: ProductSeed[] = [
  {
    name: "Strike Pro FG Boots",
    category: "Footwear",
    sport: "Football",
    price: "129.00",
    threshold: 4,
    description: "Firm-ground boots with a knit collar and a light, responsive plate.",
    variants: [
      ["40", "Black/Lime", 6],
      ["41", "Black/Lime", 9],
      ["42", "Black/Lime", 3],
      ["43", "Black/Lime", 0],
      ["44", "Black/Lime", 2],
    ],
  },
  {
    name: "Match Ball Size 5",
    category: "Equipment",
    sport: "Football",
    price: "34.90",
    description: "Thermo-bonded panels for a true flight in any weather.",
    variants: [["5", "White/Navy", 40]],
  },
  {
    name: "Club Training Jersey",
    category: "Apparel",
    sport: "Football",
    price: "29.00",
    description: "Breathable mesh jersey that dries fast between drills.",
    variants: [
      ["S", "Navy", 15],
      ["M", "Navy", 20],
      ["L", "Navy", 12],
      ["XL", "Navy", 4],
    ],
  },
  {
    name: "Shin Guards Lite",
    category: "Protection",
    sport: "Football",
    price: "19.50",
    description: "Low-profile shell with a soft EVA backing.",
    variants: [
      ["S", "Black", 10],
      ["M", "Black", 2],
      ["L", "Black", 7],
    ],
  },
  {
    name: "Court Grip Mid",
    category: "Footwear",
    sport: "Basketball",
    price: "149.00",
    threshold: 3,
    description: "Mid-top court shoe with a herringbone outsole for quick cuts.",
    variants: [
      ["41", "White", 4],
      ["42", "White", 6],
      ["43", "White", 5],
      ["44", "White", 3],
      ["45", "White", 1],
    ],
  },
  {
    name: "Indoor Game Ball Size 7",
    category: "Equipment",
    sport: "Basketball",
    price: "44.00",
    description: "Composite leather with deep channels for a sure grip.",
    variants: [["7", "Orange", 25]],
  },
  {
    name: "Ankle Support Brace",
    category: "Protection",
    sport: "Basketball",
    price: "24.00",
    description: "Lace-up brace with side stays for landings and cuts.",
    variants: [
      ["S", "Black", 8],
      ["M", "Black", 0],
      ["L", "Black", 5],
    ],
  },
  {
    name: "Baseline 100 Racket",
    category: "Equipment",
    sport: "Tennis",
    price: "189.00",
    threshold: 3,
    description: "100 sq in head, 300 g, built for control from the back of the court.",
    variants: [
      ["G2", "Graphite", 6],
      ["G3", "Graphite", 2],
    ],
  },
  {
    name: "Tour Tennis Balls",
    category: "Equipment",
    sport: "Tennis",
    price: "9.90",
    threshold: 20,
    description: "Pressurised championship balls, pack of four.",
    variants: [["4-pack", "Yellow", 120]],
  },
  {
    name: "Clay Court Shoe",
    category: "Footwear",
    sport: "Tennis",
    price: "119.00",
    description: "Full herringbone sole that sheds clay with every step.",
    variants: [
      ["40", "White/Clay", 5],
      ["42", "White/Clay", 7],
      ["44", "White/Clay", 4],
    ],
  },
  {
    name: "Vibora Carbon Padel Racket",
    category: "Equipment",
    sport: "Padel",
    price: "159.00",
    threshold: 3,
    description: "Carbon face, soft EVA core and a diamond shape for power at the net.",
    variants: [["One size", "Black/Lime", 5]],
  },
  {
    name: "Padel Balls",
    category: "Equipment",
    sport: "Padel",
    price: "7.50",
    threshold: 15,
    description: "Lower-pressure balls made for padel, pack of three.",
    variants: [["3-pack", "Yellow", 60]],
  },
  {
    name: "Tempo Road Runner",
    category: "Footwear",
    sport: "Running",
    price: "139.00",
    description: "Daily trainer with a springy foam midsole and a roomy toe box.",
    variants: [
      ["40", "Lime/Black", 8],
      ["41", "Lime/Black", 11],
      ["42", "Lime/Black", 6],
      ["43", "Grey", 9],
      ["44", "Grey", 3],
    ],
  },
  {
    name: "Featherweight Run Tee",
    category: "Apparel",
    sport: "Running",
    price: "24.00",
    description: "92 g tee with laser-cut vents across the back.",
    variants: [
      ["S", "Lime", 14],
      ["M", "Lime", 18],
      ["L", "Black", 16],
    ],
  },
  {
    name: "Hydration Vest 5L",
    category: "Bags & Accessories",
    sport: "Running",
    price: "64.00",
    description: "Two soft flasks up front, room for a jacket at the back.",
    variants: [
      ["S/M", "Charcoal", 6],
      ["M/L", "Charcoal", 4],
    ],
  },
  {
    name: "Mirage Anti-Fog Goggles",
    category: "Bags & Accessories",
    sport: "Swimming",
    price: "21.00",
    description: "Wide-view lenses with an anti-fog coating and UV protection.",
    variants: [
      ["One size", "Clear", 30],
      ["One size", "Smoke", 22],
    ],
  },
  {
    name: "Training Swim Cap",
    category: "Apparel",
    sport: "Swimming",
    price: "9.00",
    description: "Silicone cap that keeps its shape lap after lap.",
    variants: [["One size", "Black", 40]],
  },
  {
    name: "Hex Dumbbell 10 kg",
    category: "Equipment",
    sport: "Fitness",
    price: "39.00",
    threshold: 4,
    description: "Rubber-coated hex head that will not roll away.",
    variants: [["10 kg", "Black", 3]],
  },
  {
    name: "Grip Yoga Mat 6 mm",
    category: "Equipment",
    sport: "Fitness",
    price: "35.00",
    description: "Natural rubber base with a dry-grip top layer.",
    variants: [
      ["183 cm", "Sage", 12],
      ["183 cm", "Charcoal", 9],
    ],
  },
  {
    name: "Resistance Band Set",
    category: "Equipment",
    sport: "Fitness",
    price: "18.00",
    description: "Five latex-free bands from light to extra heavy.",
    variants: [["Set of 5", "Mixed", 26]],
  },
];

export const gearRules = [
  {
    sport: "Running",
    level: "BEGINNER",
    budget: ["50.00", "180.00"],
    products: ["Tempo Road Runner", "Featherweight Run Tee"],
  },
  {
    sport: "Tennis",
    level: "INTERMEDIATE",
    budget: ["100.00", "260.00"],
    products: ["Baseline 100 Racket", "Tour Tennis Balls", "Clay Court Shoe"],
  },
  {
    sport: "Football",
    level: "BEGINNER",
    budget: ["40.00", "200.00"],
    products: ["Strike Pro FG Boots", "Match Ball Size 5", "Shin Guards Lite"],
  },
  {
    sport: "Padel",
    level: "ADVANCED",
    budget: ["150.00", "300.00"],
    products: ["Vibora Carbon Padel Racket", "Padel Balls"],
  },
] as const;
