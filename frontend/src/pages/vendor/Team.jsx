import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMe } from "@/store/MeContext";
import { Card, PageHeader } from "@/components/common";

const ROLE_LABEL = { admin: "Owner (admin)", vendor: "Vendor staff", student: "Student" };

export default function Team() {
  const me = useMe();
  const [data, setData] = useState(null);
  const load = useCallback(async () => {
    const { data } = await axios.get(`${me.API}/users`, await me.authed());
    setData(data);
  }, [me]);
  useEffect(() => { if (me.role === "admin") load(); }, [me.role, load]);
  if (me.role !== "admin") return <Navigate to="/vendor" replace />;

  const change = async (userId, role) => {
    try {
      await axios.patch(`${me.API}/users/${userId}/role`, { role }, await me.authed());
      toast("Role updated");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Could not update role");
    }
  };

  return (
    <div className="mx-auto max-w-4xl" data-testid="team-page" data-tour="vendor-team">
      <PageHeader title="Team & access" subtitle="Everyone who signed up. Promote counter staff to Vendor to give them the console." />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead className="bg-secondary text-xs text-muted-foreground"><tr><th className="px-4 py-2.5 text-left font-medium">Name</th><th className="px-4 py-2.5 text-left font-medium">Email</th><th className="px-4 py-2.5 text-left font-medium">Role</th></tr></thead>
          <tbody>
            {data?.users.map((u) => (
              <tr key={u.user_id} className="border-t" data-testid={`team-row-${u.user_id}`}>
                <td className="px-4 py-3 font-medium">{u.name || "—"}{u.user_id === me.userId && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}</td>
                <td className="px-4 py-3 text-muted-foreground">{u.email || "—"}</td>
                <td className="px-4 py-3">
                  <Select value={u.role} onValueChange={(r) => change(u.user_id, r)}>
                    <SelectTrigger className="h-9 w-44" data-testid={`role-select-${u.user_id}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{data.roles.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r] || r}</SelectItem>)}</SelectContent>
                  </Select>
                </td>
              </tr>
            ))}
            {!data && <tr><td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">Loading…</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
