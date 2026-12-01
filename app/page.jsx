import { Suspense } from "react";
import StockCatalog from "@/components/StockCatalog";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#666]">Loading...</div>}>
      <StockCatalog />
    </Suspense>
  );
}
