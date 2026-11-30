// Demo seed data. Campus Central Café is the reference stall; the other three are labelled samples.
export const VENDOR_STALL_ID = "ccc";

export const STALLS = [
  {
    id: "ccc", name: "Campus Central Café", counter: "Counter 03", prefix: "A", sample: false,
    tagline: "Sandwiches, dosa, rice bowls and coffee", location: "Ground floor, Block 32",
    hours: "8:00 – 20:00",
    menu: [
      { id: "veg-sandwich", name: "Veg Sandwich", price: 60, category: "Snacks", veg: true, prepMins: 5, soldOut: false, stock: 24, desc: "Grilled with mint chutney, cucumber and tomato" },
      { id: "masala-dosa", name: "Masala Dosa", price: 80, category: "Meals", veg: true, prepMins: 8, soldOut: false, stock: 30, desc: "Crisp dosa with potato masala, sambar and chutney" },
      { id: "paneer-rice-bowl", name: "Paneer Rice Bowl", price: 120, category: "Meals", veg: true, prepMins: 10, soldOut: false, stock: 18, desc: "Paneer tikka over jeera rice with salad" },
      { id: "cold-coffee", name: "Cold Coffee", price: 70, category: "Beverages", veg: true, prepMins: 3, soldOut: true, stock: 0, desc: "Chilled, blended with ice cream" },
    ],
  },
  {
    id: "sth", name: "South Tiffin Hut", counter: "Counter 01", prefix: "S", sample: true,
    tagline: "Idli, vada and filter coffee", location: "Food court, Block 34", hours: "7:30 – 16:00",
    baseWait: [4, 7], crowd: "low",
    menu: [
      { id: "idli-vada", name: "Idli Vada", price: 50, category: "Meals", veg: true, prepMins: 4, soldOut: false, stock: 40, desc: "Two idli, one vada, sambar" },
      { id: "lemon-rice", name: "Lemon Rice", price: 60, category: "Meals", veg: true, prepMins: 4, soldOut: false, stock: 25, desc: "Tempered with peanuts and curry leaves" },
      { id: "filter-coffee", name: "Filter Coffee", price: 25, category: "Beverages", veg: true, prepMins: 2, soldOut: false, stock: 60, desc: "Strong decoction with hot milk" },
    ],
  },
  {
    id: "cnb", name: "Chai & Bites", counter: "Counter 05", prefix: "C", sample: true,
    tagline: "Tea, samosa and quick snacks", location: "Library lawn", hours: "9:00 – 21:00",
    baseWait: [10, 15], crowd: "high",
    menu: [
      { id: "masala-chai", name: "Masala Chai", price: 20, category: "Beverages", veg: true, prepMins: 2, soldOut: false, stock: 80, desc: "Ginger and cardamom" },
      { id: "samosa", name: "Samosa (2 pcs)", price: 30, category: "Snacks", veg: true, prepMins: 2, soldOut: false, stock: 50, desc: "With tamarind chutney" },
      { id: "bun-maska", name: "Bun Maska", price: 30, category: "Snacks", veg: true, prepMins: 3, soldOut: false, stock: 30, desc: "Soft bun with butter" },
    ],
  },
  {
    id: "gng", name: "Greens & Grills", counter: "Counter 07", prefix: "G", sample: true,
    tagline: "Wraps, salads and fresh drinks", location: "Sports complex", hours: "11:00 – 19:00",
    baseWait: [7, 11], crowd: "moderate",
    menu: [
      { id: "chicken-wrap", name: "Grilled Chicken Wrap", price: 110, category: "Meals", veg: false, prepMins: 8, soldOut: false, stock: 20, desc: "Tandoori chicken, onions, mint mayo" },
      { id: "garden-salad", name: "Garden Salad", price: 90, category: "Meals", veg: true, prepMins: 5, soldOut: false, stock: 15, desc: "Greens, chickpeas, lemon dressing" },
      { id: "lime-soda", name: "Fresh Lime Soda", price: 40, category: "Beverages", veg: true, prepMins: 2, soldOut: false, stock: 40, desc: "Sweet or salted" },
    ],
  },
];

export const REJECT_REASONS = [
  "Item ran out of stock",
  "Kitchen overloaded right now",
  "Stall closing soon",
  "Payment could not be verified",
];

export const ISSUE_TYPES = [
  "Payment deducted but order failed",
  "Charged twice",
  "Item missing from order",
  "Wrong item received",
  "Refund not received",
];

export const PAYMENT_METHODS = [
  { id: "upi", label: "UPI", hint: "Pay from any UPI app (demo)" },
  { id: "card", label: "Campus Card", hint: "Deduct from campus wallet (demo)" },
  { id: "cash", label: "Cash at counter", hint: "Pay when you collect" },
];
