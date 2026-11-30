import { ApiError, api, unwrap, type ApiResponse } from "@/lib/api/client";

export type ProcessWithdrawalPayload = {
  action: "Approve" | "Reject";
  adminNote?: string;
};

export type ProcessWithdrawalResponse = {
  withdrawalId: string;
  status: string;
  processedAt: string;
  transactionId?: string | null;
};

export type BalanceAdjustmentPayload = {
  amount: number;
  adjustmentType: "Credit" | "Debit";
  reason: string;
  referenceId?: string;
};

export type BalanceAdjustmentResponse = {
  adjustmentId: string;
  walletId: string;
  amount: number;
  balanceAfter: number;
  createdAt: string;
  adjustmentType?: string;
  currency?: string;
  availableBalance?: number;
};

export type AdminUserWalletResponse = {
  walletId: string;
  userId: string;
  balance: number;
  availableBalance: number;
  lockedBalance: number;
  currency: string;
  status: string;
  updatedAt: string;
};

export const adminLedgerService = {
  async processWithdrawal(
    id: string,
    payload: ProcessWithdrawalPayload,
  ): Promise<ProcessWithdrawalResponse> {
    const response = await api.patch<
      ApiResponse<ProcessWithdrawalResponse> | ProcessWithdrawalResponse
    >(`/api/v1/admin/wallets/withdrawals/${encodeURIComponent(id)}`, {
      action: payload.action,
      adminNote: payload.adminNote?.trim() || undefined,
    });
    return unwrap(response);
  },

  async getUserWallet(
    userId: string,
    signal?: AbortSignal,
  ): Promise<AdminUserWalletResponse | null> {
    try {
      const response = await api.get<
        ApiResponse<AdminUserWalletResponse> | AdminUserWalletResponse
      >(`/api/v1/admin/wallets/${encodeURIComponent(userId)}`, { signal });
      return unwrap(response);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) {
        return null;
      }
      throw cause;
    }
  },

  async adjustBalance(
    userId: string,
    payload: BalanceAdjustmentPayload,
    idempotencyKey?: string,
  ): Promise<BalanceAdjustmentResponse> {
    const response = await api.post<
      ApiResponse<BalanceAdjustmentResponse> | BalanceAdjustmentResponse
    >(
      `/api/v1/admin/wallets/${encodeURIComponent(userId)}/adjustments`,
      {
        amount: payload.amount,
        adjustmentType: payload.adjustmentType,
        reason: payload.reason.trim(),
        referenceId: payload.referenceId?.trim() || undefined,
      },
      idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : undefined,
    );
    return unwrap(response);
  },
};
