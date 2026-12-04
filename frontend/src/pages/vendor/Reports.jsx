import { useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useOrders } from "@/store/OrderStore";
import { byHour, byItem, byPayment, todayStats } from "@/lib/reports";
import { dateTimeOf, inr } from "@/lib/format";
import { Card, DemoTag, PageHeader, Pill, StatusPill } from "@/components/common";
import { KpiRow } from "@/pages/vendor/Dashboard";
import { PaymentPill } from "@/pages/vendor/Tickets";
import { cn } from "@/lib/utils";

const tip = { contentStyle: { borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }, cursor: { fill: "#f3f4f6" } };

const ChartCard = ({ title, children, testId }) => (
  <Card className="p-5" data-testid={testId}>
    <h2 className="mb-4 text-base font-semibold">{title}</h2>
    <div className="h-56">{children}</div>
  </Card>
);

function IssuesTable({ orders }) {
  const list = orders.filter((o) => o.issue).sort((a, b) => (a.issue.status === "open" ? -1 : 1) - (b.issue.status === "open" ? -1 : 1));
  return (
    <Card className="overflow-x-auto" data-testid="issues-table">
      <div className="px-5 py-4"><h2 className="text-base font-semibold">Order & payment issues</h2></div>
      <table className="w-full min-w-[600px] text-sm">
        <thead className="bg-secondary text-xs text-muted-foreground"><tr><th className="px-4 py-2.5 text-left font-medium">Token</th><th className="px-4 py-2.5 text-left font-medium">Issue</th><th className="px-4 py-2.5 text-left font-medium">Payment</th><th className="px-4 py-2.5 text-left font-medium">Status</th><th className="px-4 py-2.5 text-right font-medium">Amount</th></tr></thead>
        <tbody>
          {list.map((o) => (
            <tr key={o.id} className="border-t hover:bg-secondary/50">
              <td className="px-4 py-3"><Link to={`/vendor/orders/${o.id}`} className="font-token font-bold text-brand" data-testid={`issue-link-${o.token}`}>{o.token}</Link></td>
              <td className="px-4 py-3">{o.issue.type}</td>
              <td className="px-4 py-3"><PaymentPill payment={o.payment} /></td>
              <td className="px-4 py-3"><Pill tone={o.issue.status === "open" ? "warn" : "ok"}>{o.issue.status === "open" ? "Open" : "Resolved"}</Pill></td>
              <td className="px-4 py-3 text-right tnum">{inr(o.total)}</td>
            </tr>
          ))}
          {!list.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">No issues reported.</td></tr>}
        </tbody>
      </table>
    </Card>
  );
}

const FILTERS = ["all", "collected", "rejected", "active"];

function OrdersTable({ orders }) {
  const [f, setF] = useState("all");
  const list = orders.filter((o) => f === "all" || (f === "active" ? !["collected", "rejected"].includes(o.status) : o.status === f)).slice(0, 40);
  return (
    <Card className="overflow-x-auto" data-testid="orders-table">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
        <h2 className="text-base font-semibold">Today's orders</h2>
        <div className="flex gap-1">
          {FILTERS.map((x) => <button key={x} onClick={() => setF(x)} data-testid={`orders-filter-${x}`} className={cn("rounded-md px-2.5 py-1 text-xs font-medium capitalize", f === x ? "bg-foreground text-white" : "text-muted-foreground hover:bg-secondary")}>{x}</button>)}
        </div>
      </div>
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-secondary text-xs text-muted-foreground"><tr><th className="px-4 py-2.5 text-left font-medium">Token</th><th className="px-4 py-2.5 text-left font-medium">Student</th><th className="px-4 py-2.5 text-left font-medium">Placed</th><th className="px-4 py-2.5 text-left font-medium">Status</th><th className="px-4 py-2.5 text-right font-medium">Total</th></tr></thead>
        <tbody>
          {list.map((o) => (
            <tr key={o.id} className="border-t hover:bg-secondary/50">
              <td className="px-4 py-2.5"><Link to={`/vendor/orders/${o.id}`} className="font-token font-bold hover:text-brand">{o.token}</Link></td>
              <td className="px-4 py-2.5">{o.studentName}</td>
              <td className="px-4 py-2.5 tnum text-muted-foreground">{dateTimeOf(o.createdAt)}</td>
              <td className="px-4 py-2.5"><StatusPill status={o.status} /></td>
              <td className="px-4 py-2.5 text-right tnum">{inr(o.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export default function Reports() {
  const { state, vendorStallId } = useOrders();
  const stall = state.stalls.find((st) => st.id === vendorStallId) || state.stalls[0];
  const mine = state.orders.filter((o) => o.stallId === vendorStallId);
  const s = todayStats(mine);
  const avgTicket = s.collected.length ? Math.round(s.revenue / s.collected.length) : 0;

  return (
    <div className="space-y-6" data-testid="reports-page" data-tour="vendor-reports">
      <PageHeader title="Daily report" subtitle={`${stall?.name || "Stall"} · today`} action={<DemoTag>Includes generated sample history</DemoTag>} />
      <KpiRow items={[
        { id: "r-revenue", label: "Revenue", value: inr(s.revenue) },
        { id: "r-orders", label: "Orders today", value: s.today.length },
        { id: "r-avg", label: "Avg. ticket", value: inr(avgTicket) },
        { id: "r-rejected", label: "Rejected", value: s.rejected },
        { id: "r-issues", label: "Open issues", value: s.openIssues },
      ]} />
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Orders by hour" testId="chart-orders-hour">
          <ResponsiveContainer><BarChart data={byHour(s.today)}><CartesianGrid vertical={false} stroke="#e5e7eb" /><XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} /><Tooltip {...tip} /><Bar dataKey="orders" name="Orders" fill="#b43403" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Revenue by item" testId="chart-revenue-item">
          <ResponsiveContainer><BarChart data={byItem(s.today, vendorStallId)} layout="vertical" margin={{ left: 20 }}><CartesianGrid horizontal={false} stroke="#e5e7eb" /><XAxis type="number" tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => `₹${v}`} /><YAxis type="category" dataKey="name" tickLine={false} axisLine={false} fontSize={12} width={110} /><Tooltip {...tip} formatter={(v) => inr(v)} /><Bar dataKey="revenue" name="Revenue" fill="#b43403" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Payment methods" testId="chart-payments">
          <ResponsiveContainer><BarChart data={byPayment(s.today)}><CartesianGrid vertical={false} stroke="#e5e7eb" /><XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} /><Tooltip {...tip} /><Bar dataKey="orders" name="Orders" fill="#0d9488" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <IssuesTable orders={mine} />
      </div>
      <OrdersTable orders={s.today} />
    </div>
  );
}
