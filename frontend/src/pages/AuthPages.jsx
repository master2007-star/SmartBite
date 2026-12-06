import { SignIn, SignUp } from "@clerk/react";
import { Logo } from "@/components/StudentShell";

const Frame = ({ children }) => (
  <div className="flex min-h-screen">
    <div className="hidden w-[44%] flex-col justify-between bg-brand p-10 text-white lg:flex">
      <div className="[&_span]:text-white [&_a>span:first-child]:bg-white [&_a>span:first-child]:text-brand"><Logo /></div>
      <div>
        <p className="font-token text-7xl font-bold">A-128</p>
        <p className="mt-4 max-w-sm text-lg text-white/90">Order between classes, pick a slot, and collect with your token at Counter 03.</p>
      </div>
      <p className="text-sm text-white/70">Campus Central Café · Counter 03</p>
    </div>
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 lg:hidden"><Logo /></div>
      {children}
    </div>
  </div>
);

export const SignInPage = () => (
  <Frame><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" transferable={false} /></Frame>
);

export const SignUpPage = () => (
  <Frame><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></Frame>
);
