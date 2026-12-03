import { createFileRoute } from "@tanstack/react-router";
import { ledger, toCsv } from "@/server/earnings";
import { memberOf } from "@/server/http";

// The signed-in member's payout ledger as CSV.
export const Route = createFileRoute("/api/payouts.csv")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await memberOf(request);
        if (user instanceof Response) return user;
        return new Response(toCsv(await ledger(user.id)), {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="payouts.csv"',
            "cache-control": "private, no-store",
          },
        });
      },
    },
  },
});
