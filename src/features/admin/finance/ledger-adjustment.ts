import { isWalletId } from "../wallet-id";
import { userId } from "../services/admin-helpers";
import type { AdminUser } from "../services/admin-users.service";

export type IdentifierKind = "empty" | "uuid" | "keyword";

export type AdjustmentType = "Credit" | "Debit";

export const MAX_ADJUSTMENT_AMOUNT = 500_000_000;
export const MIN_REASON_LENGTH = 3;
export const MAX_REASON_LENGTH = 500;

export function classifyIdentifierQuery(raw: string): IdentifierKind {
  const trimmed = raw.trim();
  if (!trimmed) return "empty";
  if (isWalletId(trimmed)) return "uuid";
  return "keyword";
}

export function normalizeLookupTerm(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("@")) {
    return trimmed.slice(1).trim();
  }
  return trimmed;
}

export function findExactUserMatch(users: readonly AdminUser[], rawQuery: string): AdminUser | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  const lowerRaw = trimmed.toLowerCase();
  const lowerNoAt = normalizeLookupTerm(trimmed).toLowerCase();

  for (const candidate of users) {
    const uid = userId(candidate).trim().toLowerCase();
    if (uid && uid === lowerRaw) {
      return candidate;
    }

    const email = candidate.email?.trim().toLowerCase() ?? "";
    if (email && email === lowerRaw) {
      return candidate;
    }

    const username = candidate.username?.trim().toLowerCase() ?? "";
    if (username && (username === lowerRaw || username === lowerNoAt)) {
      return candidate;
    }
  }

  return null;
}

export function computeProjectedBalance(
  currentBalance: number,
  adjustmentType: AdjustmentType,
  amount: number,
): number {
  if (!Number.isFinite(currentBalance) || !Number.isFinite(amount)) {
    return currentBalance;
  }
  return adjustmentType === "Credit" ? currentBalance + amount : currentBalance - amount;
}

export function validateAdjustmentInput(input: {
  resolvedUserId: string;
  amountInput: string;
  adjustmentType: AdjustmentType;
  reason: string;
  availableBalance?: number | null;
  walletExists?: boolean;
}): { ok: true; amount: number; reason: string } | { ok: false; message: string } {
  const uid = input.resolvedUserId.trim();
  if (!isWalletId(uid)) {
    return {
      ok: false,
      message: "Vui lòng chọn hoặc nhập đúng Email, Username hoặc User ID của người dùng.",
    };
  }

  if (input.walletExists === false) {
    return {
      ok: false,
      message: "Người dùng này chưa khởi tạo ví nên chưa thể điều chỉnh số dư.",
    };
  }

  const rawAmount = Number(input.amountInput);
  if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_ADJUSTMENT_AMOUNT) {
    return {
      ok: false,
      message: "Số tiền điều chỉnh phải lớn hơn 0 và không vượt quá 500.000.000 ₫.",
    };
  }

  const scaled = Math.round(rawAmount * 100);
  if (Math.abs(rawAmount * 100 - scaled) > 1e-6) {
    return {
      ok: false,
      message: "Số tiền điều chỉnh tối đa 2 chữ số thập phân.",
    };
  }

  if (
    input.adjustmentType === "Debit" &&
    input.availableBalance != null &&
    rawAmount > input.availableBalance
  ) {
    return {
      ok: false,
      message: "Số tiền trừ vượt quá số dư khả dụng hiện tại của ví.",
    };
  }

  const trimmedReason = input.reason.trim();
  if (trimmedReason.length < MIN_REASON_LENGTH) {
    return {
      ok: false,
      message: `Vui lòng nhập lý do đối soát (tối thiểu ${MIN_REASON_LENGTH} ký tự).`,
    };
  }

  if (trimmedReason.length > MAX_REASON_LENGTH) {
    return {
      ok: false,
      message: `Lý do đối soát tối đa ${MAX_REASON_LENGTH} ký tự.`,
    };
  }

  return { ok: true, amount: rawAmount, reason: trimmedReason };
}
