import type { TemplateId } from "../studio/model";

/**
 * Kinds of business, each backed by a working template. The menu is grouped
 * by what the business does, not by product feature, because every template
 * already runs its own store, bookings or records.
 */
export const BUSINESS_TYPES: { id: TemplateId; label: string; hint: string }[] =
  [
    {
      id: "botanical",
      label: "Online shop",
      hint: "Sell products with stock and delivery.",
    },
    { id: "table", label: "Restaurant", hint: "Take orders and book tables." },
    {
      id: "freshbasket",
      label: "Grocery delivery",
      hint: "Delivery slots that fill up.",
    },
    { id: "glow", label: "Salon & clinic", hint: "Clients book a free slot." },
    {
      id: "fixright",
      label: "Home services",
      hint: "Visits, technicians and jobs.",
    },
    {
      id: "studio",
      label: "Events & workshops",
      hint: "Sell seats until they're full.",
    },
    {
      id: "brightminds",
      label: "Classes & tuition",
      hint: "Admissions and fee records.",
    },
    {
      id: "pulse",
      label: "Gym & memberships",
      hint: "Plans and check-in points.",
    },
    {
      id: "volt",
      label: "Shop with rewards",
      hint: "Loyalty by phone number.",
    },
    {
      id: "folio",
      label: "Portfolio & studio",
      hint: "Your work, enquiries and quotes.",
    },
  ];
