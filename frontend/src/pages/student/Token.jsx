import { Link, Navigate } from "react-router-dom";
import { TokenView } from "@/components/TokenView";
import { useMe } from "@/store/MeContext";
import { useOrders } from "@/store/OrderStore";

export default function Token() {
  const me = useMe();
  const { state, refresh } = useOrders();
  return <TokenView me={me} state={state} refresh={refresh} LinkComponent={Link} NavigateComponent={Navigate} />;
}
