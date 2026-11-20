import { readDemoState, writeDemoState } from "./staff-admin-demo";

export type Withdrawal = {
  id: string;
  sellerName: string;
  amount: number;
  bankCode: string;
  accountNumber: string;
  accountHolderName: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  reason?: string;
};

const key = "phase2-withdrawals";
const openingBalance = 2_500_000;
const initial: Withdrawal[] = [
  { id: "WD-001", sellerName: "Gian hàng Nexus Demo", amount: 650_000, bankCode: "VCB", accountNumber: "**** 0428", accountHolderName: "NGUYEN MINH ANH", status: "PENDING", createdAt: "2026-10-29T09:30:00+07:00" },
  { id: "WD-002", sellerName: "Gian hàng Nexus Demo", amount: 400_000, bankCode: "TCB", accountNumber: "**** 1930", accountHolderName: "NGUYEN MINH ANH", status: "APPROVED", createdAt: "2026-10-27T14:20:00+07:00" },
];

export function readWithdrawals(): Withdrawal[] {
  return readDemoState(key, initial);
}

export function withdrawalBalances(items: Withdrawal[]) {
  const frozen = items.filter((item) => item.status === "PENDING").reduce((sum, item) => sum + item.amount, 0);
  const paid = items.filter((item) => item.status === "APPROVED").reduce((sum, item) => sum + item.amount, 0);
  return { available: openingBalance - frozen - paid, frozen, paid };
}

export function createWithdrawal(input: Pick<Withdrawal, "amount" | "bankCode" | "accountNumber" | "accountHolderName">): Withdrawal[] {
  const items = readWithdrawals();
  if (!Number.isFinite(input.amount) || input.amount < 50_000 || !Number.isInteger(input.amount)) throw new Error("Số tiền rút tối thiểu là 50.000 ₫ và phải là số nguyên.");
  if (input.amount > withdrawalBalances(items).available) throw new Error("Số dư khả dụng không đủ để tạo yêu cầu.");
  if (!input.bankCode.trim() || !input.accountNumber.trim() || !input.accountHolderName.trim()) throw new Error("Vui lòng nhập đầy đủ thông tin tài khoản nhận tiền.");
  const next = [{ ...input, id: `WD-${Date.now()}`, sellerName: "Gian hàng Nexus Demo", bankCode: input.bankCode.trim().toUpperCase(), accountNumber: input.accountNumber.trim(), accountHolderName: input.accountHolderName.trim(), status: "PENDING" as const, createdAt: new Date().toISOString() }, ...items];
  writeDemoState(key, next);
  return next;
}

export function decideWithdrawal(id: string, status: "APPROVED" | "REJECTED", reason: string): Withdrawal[] {
  const items = readWithdrawals();
  const target = items.find((item) => item.id === id);
  if (!target || target.status !== "PENDING") throw new Error("Yêu cầu này không còn ở trạng thái chờ duyệt.");
  if (!reason.trim()) throw new Error("Vui lòng nhập lý do quyết định.");
  target.status = status;
  target.reason = reason.trim();
  writeDemoState(key, items);
  return items;
}
