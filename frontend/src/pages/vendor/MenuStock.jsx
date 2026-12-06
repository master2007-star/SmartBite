import { useState } from "react";
import { Megaphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useOrders } from "@/store/OrderStore";
import { Card, PageHeader, Pill, VegMark } from "@/components/common";
import { cn } from "@/lib/utils";

function ItemRow({ item, stallId }) {
  const { dispatch } = useOrders();
  const [price, setPrice] = useState(String(item.price));
  const [stock, setStock] = useState(String(item.stock));
  const update = (patch, msg) => { dispatch({ type: "UPDATE_ITEM", stallId, itemId: item.id, patch }); if (msg) toast(msg); };
  const dirty = Number(price) !== item.price || Number(stock) !== item.stock;
  const save = () => {
    const p = Math.max(1, Math.round(Number(price) || item.price));
    const s = Math.max(0, Math.round(Number(stock) || 0));
    setPrice(String(p)); setStock(String(s));
    update({ price: p, stock: s, soldOut: s === 0 ? true : item.stock === 0 ? false : item.soldOut }, `${item.name} saved`);
  };
  return (
    <tr className="border-t" data-testid={`stock-row-${item.id}`}>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2"><VegMark veg={item.veg} /><span className="font-medium">{item.name}</span></div>
        <span className="text-xs text-muted-foreground">{item.category} · {item.prepMins} min prep</span>
      </td>
      <td className="px-4 py-3 text-right"><Input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} className="ml-auto h-9 w-24 text-right tnum" aria-label={`${item.name} price`} data-testid={`price-input-${item.id}`} /></td>
      <td className="px-4 py-3 text-right"><Input type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} className="ml-auto h-9 w-20 text-right tnum" aria-label={`${item.name} stock`} data-testid={`stock-input-${item.id}`} /></td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <Switch checked={!item.soldOut} disabled={item.stock === 0 && Number(stock) === 0} onCheckedChange={(v) => update({ soldOut: !v }, `${item.name} ${v ? "available" : "marked sold out"}`)} aria-label={`${item.name} available`} data-testid={`available-switch-${item.id}`} />
          <Pill tone={item.soldOut ? "bad" : "ok"}>{item.soldOut ? "Sold out" : "Available"}</Pill>
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        <Button size="sm" variant={dirty ? "default" : "ghost"} disabled={!dirty} className={cn(dirty && "bg-brand hover:bg-brand/90")} onClick={save} data-testid={`save-item-${item.id}`}>Save</Button>
      </td>
    </tr>
  );
}

function StallControls({ stallId }) {
  const { state, dispatch } = useOrders();
  const settings = state.settings[stallId] || {};
  const [msg, setMsg] = useState(settings.broadcast || "");
  const set = (patch, t) => { dispatch({ type: "SET_STALL_SETTINGS", stallId, patch }); toast(t); };
  return (
    <Card className="p-5" data-testid="stall-controls" data-tour="vendor-menu">
      <h2 className="text-base font-semibold md:text-lg">Rush-hour controls</h2>
      <div className="mt-4 flex items-center gap-2">
        <Switch id="acc" checked={settings.accepting !== false} onCheckedChange={(v) => set({ accepting: v }, v ? "Accepting orders" : "New orders paused")} data-testid="menu-accepting-switch" />
        <Label htmlFor="acc">Accept new orders</Label>
      </div>
      <p className="mt-5 text-sm font-medium">Extra kitchen delay for new orders</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {[0, 5, 10, 15].map((m) => (
          <button key={m} onClick={() => set({ delayMins: m }, m ? `Wait times +${m} min` : "Delay cleared")} data-testid={`stall-delay-${m}`} aria-pressed={(settings.delayMins || 0) === m}
            className={cn("rounded-md border px-3 py-1.5 text-sm font-medium transition-colors duration-150", (settings.delayMins || 0) === m ? "border-foreground bg-foreground text-background" : "hover:bg-secondary")}>
            {m ? `+${m} min` : "None"}
          </button>
        ))}
      </div>
      <Label htmlFor="broadcast" className="mt-5 block">Announcement on your menu</Label>
      <div className="mt-2 flex gap-2">
        <Input id="broadcast" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={100} placeholder="e.g. Dosa batter fresh at 1 pm" data-testid="broadcast-input" />
        <Button variant="outline" onClick={() => set({ broadcast: msg.trim() }, msg.trim() ? "Announcement posted" : "Announcement removed")} data-testid="broadcast-save-button"><Megaphone className="mr-1 h-4 w-4" /> Post</Button>
      </div>
    </Card>
  );
}

export default function MenuStock() {
  const { state, vendorStallId } = useOrders();
  const stall = state.stalls.find((s) => s.id === vendorStallId) || state.stalls[0];
  return (
    <div data-testid="menu-stock-page">
      <PageHeader title="Menu & stock" subtitle={`${stall.name} · Stock reduces automatically with every order; items sell out at zero.`} />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-secondary text-xs text-muted-foreground">
              <tr><th className="px-4 py-2.5 text-left font-medium">Item</th><th className="px-4 py-2.5 text-right font-medium">Price (₹)</th><th className="px-4 py-2.5 text-right font-medium">Stock</th><th className="px-4 py-2.5 text-left font-medium">Availability</th><th className="px-4 py-2.5" /></tr>
            </thead>
            <tbody>{stall.menu.map((m) => <ItemRow key={`${m.id}-${m.price}-${m.stock}`} item={m} stallId={vendorStallId} />)}</tbody>
          </table>
        </Card>
        <StallControls stallId={vendorStallId} />
      </div>
    </div>
  );
}
