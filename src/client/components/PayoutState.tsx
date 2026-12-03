import { ChoiceSelect } from "@/client/components/ChoiceSelect";

export const PAYOUT_STATES = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "paid", label: "Paid" },
] as const;

export type PayoutStateValue = (typeof PAYOUT_STATES)[number]["value"];

export function PayoutStateSelect({ value, onChange }: { value: PayoutStateValue; onChange: (value: PayoutStateValue) => void }) {
  return <ChoiceSelect testId="payout-state" className="w-32" value={value} options={PAYOUT_STATES} onChange={onChange} />;
}
