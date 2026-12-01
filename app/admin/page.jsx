import { Suspense } from "react";
import AdminPinGate from "@/components/AdminPinGate";

export const metadata = {
  title: "Stock Admin",
  description: "Manage live inventory catalog",
};

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#666]">Loading...</div>}>
      <AdminPinGate />
    </Suspense>
  );
}
