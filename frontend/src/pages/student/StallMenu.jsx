import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Megaphone, Minus, PauseCircle, Plus, ShoppingBag, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useOrders, useStall } from "@/store/OrderStore";
import { useCart } from "@/store/CartStore";
import { inr, waitInfo } from "@/lib/format";
import { CrowdMeter, DemoTag, EmptyState, Pill, VegMark, WaitBlock } from "@/components/common";
import { cn } from "@/lib/utils";

export const Stepper = ({ qty, onChange, max, testId }) => (
  <div className="nm-inset inline-flex items-center rounded-2xl" data-testid={testId}>
    <button className="flex h-9 w-9 items-center justify-center hover:bg-secondary" onClick={() => onChange(qty - 1)} aria-label="Decrease" data-testid={`${testId}-dec`}><Minus className="h-4 w-4" /></button>
    <span className="w-7 text-center text-sm rounded-full bg-[#1c1917] px-3 py-1 font-extrabold text-white tnum" data-testid={`${testId}-qty`}>{qty}</span>
    <button className="flex h-9 w-9 items-center justify-center hover:bg-secondary disabled:opacity-40" disabled={qty >= max} onClick={() => onChange(qty + 1)} aria-label="Increase" data-testid={`${testId}-inc`}><Plus className="h-4 w-4" /></button>
  </div>
);

function ItemRow({ stall, item, paused }) {
  const cart = useCart();
  const [imgSrc, setImgSrc] = useState(item.image || "/images/menu/fallback.svg");
  const qty = cart.cart.stallId === stall.id ? cart.qtyOf(item.id) : 0;
  const add = () => {
    if (cart.cart.stallId && cart.cart.stallId !== stall.id) toast("Cart switched to " + stall.name, { description: "Your cart can hold one stall at a time." });
    cart.setQty(stall.id, item, 1);
  };
  return (
    <li className="nm-raised-sm my-3 flex items-start gap-4 rounded-[1.5rem] p-4" data-testid={`menu-item-${item.id}`}>
      <img
        src={imgSrc}
        alt={item.imageAlt || item.name}
        onError={() => {
          if (imgSrc !== "/images/menu/fallback.svg") setImgSrc("/images/menu/fallback.svg");
        }}
        className={cn("h-28 w-28 shrink-0 rounded-[1.25rem] border bg-secondary object-cover shadow-[5px_5px_12px_rgb(150_118_82/0.3)]", item.soldOut && "opacity-60 grayscale")}
        data-testid={`menu-item-image-${item.id}`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <VegMark veg={item.veg} />
          <p className={cn("font-semibold", item.soldOut && "text-muted-foreground")}>{item.name}</p>
          <Pill tone={item.soldOut ? "bad" : "ok"} dot={false} className="px-1.5 py-0 text-[10px] font-bold uppercase" data-testid={`availability-badge-${item.id}`}>
            {item.soldOut ? "SOLD OUT" : "AVAILABLE"}
          </Pill>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{item.desc}</p>
        <p className="mt-2 flex items-center gap-3 text-sm">
          <span className="rounded-full bg-[#1c1917] px-3 py-1 font-extrabold text-white tnum">{inr(item.price)}</span>
          <span className="nm-inset inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-foreground"><Timer className="h-3.5 w-3.5" />{item.prepMins} min prep</span>
        </p>
      </div>
      <div className="shrink-0 pt-1">
        {item.soldOut ? (
          <Pill tone="bad" data-testid={`sold-out-${item.id}`}>Sold out</Pill>
        ) : qty ? (
          <Stepper qty={qty} max={item.stock} onChange={(n) => cart.setQty(stall.id, item, n)} testId={`stepper-${item.id}`} />
        ) : (
          <Button variant="outline" className="cta-brand h-11 px-6 text-sm" disabled={paused} onClick={add} data-testid={`add-${item.id}`}>Add</Button>
        )}
      </div>
    </li>
  );
}

export function CartSheet({ open, onOpenChange }) {
  const cart = useCart();
  const navigate = useNavigate();
  const stall = useStall(cart.cart.stallId);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col sm:max-w-md" data-testid="cart-sheet">
        <SheetHeader><SheetTitle>Your cart{stall ? ` · ${stall.name}` : ""}</SheetTitle></SheetHeader>
        {cart.count === 0 || !stall ? (
          <EmptyState title="Cart is empty" body="Add something tasty from a stall menu." testId="cart-empty" />
        ) : (
          <>
            <ul className="mt-4 flex-1 divide-y overflow-y-auto">
              {cart.cart.lines.map((l) => {
                const item = stall.menu.find((m) => m.id === l.itemId);
                return (
                  <li key={l.itemId} className="flex items-center justify-between gap-3 py-3" data-testid={`cart-line-${l.itemId}`}>
                    <div><p className="font-medium">{l.name}</p><p className="text-sm text-muted-foreground tnum">{inr(l.price)} × {l.qty}</p></div>
                    <Stepper qty={l.qty} max={item?.stock || 0} onChange={(n) => cart.setQty(stall.id, item, n)} testId={`cart-stepper-${l.itemId}`} />
                  </li>
                );
              })}
            </ul>
            <div className="border-t pt-4">
              <div className="mb-4 flex justify-between text-base font-semibold"><span>Subtotal</span><span className="tnum" data-testid="cart-subtotal">{inr(cart.subtotal)}</span></div>
              <Button className="h-12 w-full bg-brand text-base hover:bg-brand/90" onClick={() => { onOpenChange(false); navigate("/checkout"); }} data-testid="cart-checkout-button">Choose pickup slot</Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

const CATS = ["All", "Meals", "Snacks", "Beverages"];

export default function StallMenu() {
  const { stallId } = useParams();
  const { state } = useOrders();
  const stall = useStall(stallId);
  const cart = useCart();
  const [cat, setCat] = useState("All");
  const [vegOnly, setVegOnly] = useState(false);
  const [open, setOpen] = useState(false);
  if (!stall) return <EmptyState title="Stall not found" action={<Link to="/stalls" className="text-brand underline">Back to stalls</Link>} />;

  const info = waitInfo(state, stall);
  const settings = state.settings[stall.id] || {};
  const paused = settings.accepting === false;
  const items = stall.menu.filter((m) => (cat === "All" || m.category === cat) && (!vegOnly || m.veg));
  const showBar = cart.count > 0 && cart.cart.stallId === stall.id;

  return (
    <div className="pb-24" data-testid="stall-menu-page">
      <Link to="/stalls" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground" data-testid="back-to-stalls"><ArrowLeft className="h-4 w-4" /> All stalls</Link>
      <div className="mb-6 flex flex-col gap-4 nm-raised rounded-[1.75rem] p-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl" data-testid="stall-name">{stall.name}</h1>
            {stall.sample && <DemoTag>Sample stall</DemoTag>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{stall.counter} · {stall.location} · {stall.hours}</p>
        </div>
        <div className="flex items-end gap-6">
          <WaitBlock info={info} testId="menu-wait" />
          <CrowdMeter level={info.crowd} />
        </div>
      </div>
      {paused && <p className="mb-4 flex items-center gap-2 rounded-lg bg-bad-bg px-4 py-3 text-sm text-bad-fg" data-testid="stall-paused"><PauseCircle className="h-4 w-4" /> This stall has paused new orders for now.</p>}
      {settings.broadcast && <p className="mb-4 flex items-center gap-2 rounded-lg bg-warn-bg px-4 py-3 text-sm text-warn-fg" data-testid="stall-broadcast"><Megaphone className="h-4 w-4" /> {settings.broadcast}</p>}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 overflow-x-auto" role="tablist">
          {CATS.map((c) => (
            <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)} data-testid={`menu-cat-${c.toLowerCase()}`}
              className={cn("rounded-full px-4 py-2 text-sm font-bold transition-all duration-150 nm-raised-sm", cat === c ? "border-foreground bg-foreground text-white" : "bg-card hover:bg-secondary")}>{c}</button>
          ))}
        </div>
        <div className="flex items-center gap-2"><Switch id="veg" checked={vegOnly} onCheckedChange={setVegOnly} data-testid="veg-only-switch" /><Label htmlFor="veg">Veg only</Label></div>
      </div>
      <ul className="rounded-[1.75rem] px-2 py-2" data-tour="student-menu">
        {items.map((m) => <ItemRow key={m.id} stall={stall} item={m} paused={paused} />)}
        {!items.length && <li className="py-10 text-center text-sm text-muted-foreground">No items in this filter.</li>}
      </ul>
      <AnimatePresence>
        {showBar && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            className="fixed inset-x-0 bottom-16 z-20 px-4 md:bottom-6">
            <button onClick={() => setOpen(true)} data-testid="view-cart-bar"
              className="mx-auto flex h-16 w-full max-w-xl items-center justify-between rounded-[1.75rem] bg-[#1c1917] px-6 text-white shadow-[0_18px_35px_-10px_rgb(28_25_23/0.7)] transition-transform duration-150 hover:scale-[1.01]">
              <span className="flex items-center gap-2 text-sm font-medium"><ShoppingBag className="h-5 w-5" /> {cart.count} item{cart.count > 1 ? "s" : ""} · <span className="tnum">{inr(cart.subtotal)}</span></span>
              <span className="text-sm font-semibold">View cart →</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <CartSheet open={open} onOpenChange={setOpen} />
    </div>
  );
}
