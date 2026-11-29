/**
 * The store's contact details, shown in the footer and on /contact.
 * Demo values for the CSC 490 project: replace them with the team's real details before going live.
 */
export const storeInfo = {
  email: "support@solacesports.example",
  phone: "+961 1 234 567",
  whatsapp: "+961 70 123 456",
  address: ["Hamra Street, Solace Building, Ground floor", "Beirut, Lebanon"],
  hours: [
    { days: "Monday to Friday", time: "9:00 to 19:00" },
    { days: "Saturday", time: "10:00 to 17:00" },
    { days: "Sunday", time: "Closed" },
  ],
  instagram: "@solace.sports",
} as const;

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
export const whatsappHref = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;
