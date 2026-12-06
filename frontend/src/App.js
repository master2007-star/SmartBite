import "@/App.css";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { Show } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { Toaster } from "@/components/ui/sonner";
import { isVendorRole, MeProvider, useMe } from "@/store/MeContext";
import { OrderStoreProvider } from "@/store/OrderStore";
import { CartProvider } from "@/store/CartStore";
import StudentShell from "@/components/StudentShell";
import VendorShell from "@/components/VendorShell";
import Landing from "@/pages/Landing";
import { SignInPage, SignUpPage } from "@/pages/AuthPages";
import Stalls from "@/pages/student/Stalls";
import StallMenu from "@/pages/student/StallMenu";
import Checkout from "@/pages/student/Checkout";
import OrderTrack from "@/pages/student/OrderTrack";
import Orders from "@/pages/student/Orders";
import Token from "@/pages/student/Token";
import Timetable from "@/pages/student/Timetable";
import Notifications from "@/pages/student/Notifications";
import Dashboard from "@/pages/vendor/Dashboard";
import Incoming from "@/pages/vendor/Incoming";
import Kitchen from "@/pages/vendor/Kitchen";
import Verify from "@/pages/vendor/Verify";
import MenuStock from "@/pages/vendor/MenuStock";
import Reports from "@/pages/vendor/Reports";
import OrderDetail from "@/pages/vendor/OrderDetail";
import Team from "@/pages/vendor/Team";

function SignedInApp() {
  const me = useMe();
  return (
    <OrderStoreProvider>
      <CartProvider userId={me.userId}>
        <Outlet />
      </CartProvider>
    </OrderStoreProvider>
  );
}

const Protected = () => (
  <>
    <Show when="signed-in"><MeProvider><SignedInApp /></MeProvider></Show>
    <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
  </>
);

const HomeRedirect = () => {
  const me = useMe();
  return <Navigate to={isVendorRole(me.role) ? "/vendor" : "/stalls"} replace />;
};

const Home = () => (
  <>
    <Show when="signed-out"><Landing /></Show>
    <Show when="signed-in"><MeProvider><HomeRedirect /></MeProvider></Show>
  </>
);

const Alerts = () => {
  const me = useMe();
  return <Notifications viewer={{ audience: "student", userId: me.userId }} />;
};

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="smartbite:theme" disableTransitionOnChange>
      <BrowserRouter>
        <ClerkAuthProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/sign-in/*" element={<SignInPage />} />
          <Route path="/sign-up/*" element={<SignUpPage />} />
          <Route element={<Protected />}>
            <Route element={<StudentShell />}>
              <Route path="/stalls" element={<Stalls />} />
              <Route path="/stalls/:stallId" element={<StallMenu />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/token" element={<Token />} />
              <Route path="/timetable" element={<Timetable />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/orders/:orderId" element={<OrderTrack />} />
              <Route path="/alerts" element={<Alerts />} />
            </Route>
            <Route path="/vendor" element={<VendorShell />}>
              <Route index element={<Dashboard />} />
              <Route path="incoming" element={<Incoming />} />
              <Route path="kitchen" element={<Kitchen />} />
              <Route path="verify" element={<Verify />} />
              <Route path="menu" element={<MenuStock />} />
              <Route path="reports" element={<Reports />} />
              <Route path="orders/:orderId" element={<OrderDetail />} />
              <Route path="team" element={<Team />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster position="top-center" richColors={false} />
        </ClerkAuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
