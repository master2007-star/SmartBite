# SmartBite — PRD

## Original problem statement
Create SmartBite as a modern, clean campus canteen ordering and queue-management application for students and canteen vendors. The user wants both a web app and a mobile app; prioritize the web app as the first launch and make the experience responsive and mobile-friendly, with architecture and UI patterns suitable for a later native mobile version. Use the supplied Student and Vendor prototype PDFs as the source of truth for workflows and screens. Student flows include stall discovery with crowd levels and labelled wait-time sources, menu and item selection, cart, ASAP or scheduled pickup slots, demo payment choice, order confirmation, live order tracking, notifications, digital pickup token/QR placeholder and order history. Vendor flows include dashboard, incoming order accept/reject with reason, kitchen preparation queue, delay updates, menu and inventory controls, pickup token verification and collection, daily reports/charts, and order/payment issue details. Use the reference sample data: Campus Central Café, Counter 03, Veg Sandwich ₹60, Masala Dosa ₹80, Paneer Rice Bowl ₹120, Cold Coffee ₹70 initially sold out, and sample order token A-128. Use React, JavaScript, TypeScript where useful, Tailwind CSS, Framer Motion and Recharts; organize reusable components and shared role-based order state. Keep payments, QR scanning and live notifications as clearly labelled demo simulations unless a real backend is later added. Make the visual style polished, professional, accessible, responsive and modern-clean, with strong typography, clear hierarchy and restrained colors. Use the user's broader programming skills appropriately for the frontend and leave clean integration boundaries for a future Node.js API and database.

User choices: email+password login; data stored in browser; Campus Central Café + 3 sample stalls; owner email vendor@lpu.in. PDFs were never received.

## Architecture
- Auth: Emergent-managed Clerk (email/password). FastAPI `/api/me`, `/api/users`, `/api/users/{id}/role`; roles admin/vendor/student in Mongo.
- Order state: pure reducer `src/lib/orders.js` (action boundary for a future Node API), persistence in `src/services/repository.js` (localStorage, cross-tab sync), seed `src/data/seed.js`.
- Student shell (bottom nav on mobile) + Vendor shell (sidebar).

## Implemented (2026-11-30)
- Student: stalls with crowd + labelled wait source, menu (categories, veg filter, sold-out), cart sheet, ASAP/scheduled slots, demo payment (UPI/Card/Cash, failure simulation), confirmation, token + QR placeholder, live timeline, simulate vendor update, report issue, history, alerts.
- Vendor: dashboard KPIs, incoming accept/reject with reason, kitchen kanban with delays, verify token + simulated scan + collect, menu price/stock/availability + rush controls, reports (Recharts), order detail with payment & issue resolution, team roles (admin).

## Backlog
- P0: full end-to-end testing pass (not yet run)
- P1: Node.js API + shared DB so vendor sees orders across devices; align screens with prototype PDFs
- P2: real payments, real QR scanning, push notifications, native mobile app
