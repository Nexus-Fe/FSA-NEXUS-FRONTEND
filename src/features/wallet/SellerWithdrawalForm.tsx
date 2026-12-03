"use client";

import { useRef, useState, type FormEvent } from "react";
import { Notice } from "@/components/ui/Notice";
import { Card } from "@/components/ui/Primitives";
import { SelectBox } from "@/components/ui/SelectBox";
import { ErrorState } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";
import type { ResourceState } from "@/lib/api/use-api-resource";
import { describeError, formatError } from "@/lib/errors/error-messages";
import { createIntentKeyStore, isDefiniteOutcome } from "@/lib/idempotency/intent-key";
import { formatMoney } from "@/lib/presentation";
import { maskAccountNumber, type BankAccount } from "./bank-accounts";
import { withdrawalService } from "./services/withdrawal.service";
import type { WalletBalance, WithdrawalRequest } from "./types";

type Props = {
  balance: WalletBalance | null;
  accounts: ResourceState<BankAccount[]>;
  onManageAccounts: () => void;
  onClose: () => void;
  onBalanceStale: () => void;
  onCreated: () => void;
};

export function SellerWithdrawalForm({ balance, accounts, onManageAccounts, onClose, onBalanceStale, onCreated }: Props) {
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState<WithdrawalRequest | null>(null);
  const intent = useRef(createIntentKeyStore());
  const inFlight = useRef(false);

  const list = accounts.data ?? [];
  const selected = list.find((account) => account.id === accountId)
    ?? list.find((account) => account.isDefault);
  const available = balance?.availableBalance;
  const value = Number(amount);
  let amountError = "";
  if (amount !== "" && (!/^\d+$/.test(amount) || !Number.isSafeInteger(value) || value < 50_000 || value > 500_000_000)) {
    amountError = "Nhập số tiền nguyên từ 50.000 đến 500.000.000 ₫.";
  } else if (available !== undefined && value > available) {
    amountError = "Số tiền vượt số dư có thể rút.";
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    if (uncertain === null && (!selected || !amount || amountError || balance?.status.toUpperCase() !== "ACTIVE")) return;

    const request: WithdrawalRequest | null = uncertain ?? (selected ? { amount: value, currency: "VND", bankAccountId: selected.id } : null);
    if (!request) return;
    const key = intent.current.keyFor(JSON.stringify(request));
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await withdrawalService.create(request, key);
      intent.current.settle();
      setUncertain(null);
      setAmount("");
      setAccountId("");
      onCreated();
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : undefined;
      if (isDefiniteOutcome(status)) {
        intent.current.settle();
        setUncertain(null);
        setError(formatError(describeError(cause, { operation: "write" })));
        if (cause instanceof ApiError) {
          if (cause.errorCode === "BANK_ACCOUNT_NOT_FOUND") accounts.reload();
          if (cause.errorCode === "INSUFFICIENT_BALANCE") onBalanceStale();
        }
      } else {
        setUncertain(request);
        setError("Chưa rõ lệnh đã được ghi nhận hay chưa. Gửi lại để kiểm tra kết quả của cùng lệnh.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <Card className="card-pad">
    <form className="auth-fields" onSubmit={(event) => void submit(event)} noValidate>
      <h2>Rút tiền</h2>
      <div className="info-row"><span>Số dư khả dụng hiện tại</span><strong>{available === undefined ? "—" : formatMoney(available)}</strong></div>
      {accounts.error && <ErrorState title="Không tải được tài khoản ngân hàng" cause={accounts.error} onRetry={accounts.reload} />}
      {accounts.loading && !accounts.data && <p role="status">Đang tải tài khoản ngân hàng…</p>}
      {accounts.data?.length === 0 && !uncertain && <div>
        <button type="button" className="button button-secondary" onClick={onManageAccounts}>Thêm tài khoản nhận tiền</button>
      </div>}
      {(selected || (accounts.data && accounts.data.length > 0)) && <div className="field-wrap">
        <span>Tài khoản nhận tiền</span>
        <SelectBox ariaLabel="Tài khoản nhận tiền" value={uncertain?.bankAccountId ?? selected?.id ?? ""}
          options={list.map((account) => ({
            value: account.id,
            label: `${account.bankName} · ${maskAccountNumber(account.accountNumber)} · ${account.accountHolderName}${account.isDefault ? " (Mặc định)" : ""}`,
          }))}
          onChange={setAccountId} disabled={busy || Boolean(uncertain)} />
      </div>}
      <label className="field-wrap">Số tiền muốn rút (₫)
        <input className="field seller-money-input" inputMode="numeric" value={amount}
          disabled={busy || Boolean(uncertain)} aria-invalid={Boolean(amountError)}
          aria-describedby={amountError ? "seller-withdrawal-amount-error" : undefined}
          onChange={(event) => setAmount(event.target.value)} />
      </label>
      {amountError && <Notice tone="danger" id="seller-withdrawal-amount-error" role="alert">{amountError}</Notice>}
      <div className="info-row"><span>Khả dụng dự kiến sau khi rút</span>
        <strong aria-live="polite">{available !== undefined && amount && !amountError ? formatMoney(available - value) : "—"}</strong>
      </div>
      {error && <Notice tone="danger" role="alert">{error}</Notice>}
      <div className="action-row">
        <button className="button button-primary" type="submit"
          disabled={busy || (!uncertain && (!selected || !amount || Boolean(amountError) || balance?.status.toUpperCase() !== "ACTIVE"))}>
          {busy ? "Đang gửi…" : uncertain ? "Gửi lại lệnh" : "Gửi lệnh rút"}
        </button>
        <button className="button button-secondary" type="button" disabled={busy || Boolean(uncertain)}
          onClick={() => { setAccountId(""); setAmount(""); setError(""); onClose(); }}>Đóng</button>
      </div>
    </form>
  </Card>;
}
