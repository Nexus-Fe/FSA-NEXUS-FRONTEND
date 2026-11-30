import { normalizeAuctionStatus } from "./contract";

export type AuctionMilestoneIcon = "clock" | "gavel" | "flag" | "wallet" | "receiptText";

export type AuctionMilestoneStep = {
  label: string;
  icon: AuctionMilestoneIcon;
  isCurrent: boolean;
  isDone: boolean;
};

export type AuctionMilestoneComputation = {
  badgeLabel: string;
  steps: AuctionMilestoneStep[];
};

const MILESTONE_DEFS: readonly { label: string; icon: AuctionMilestoneIcon }[] = [
  { label: "Chờ staff duyệt", icon: "clock" },
  { label: "Đang diễn ra", icon: "gavel" },
  { label: "Đã kết thúc", icon: "flag" },
  { label: "Chờ thanh toán", icon: "wallet" },
  { label: "Đã thanh toán", icon: "receiptText" },
];

export type AuctionMilestoneInput = {
  status: string | null | undefined;
  approvedAt?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  rejected?: boolean;
  secondChanceStatus?: string | null;
  orders?: readonly { status: string; paidAt?: string | null; paymentFailed?: boolean }[];
  resultPhase?: string | null;
};

/** Computes the 5-step progress bar and status badge for a seller auction detail view. */
export function computeAuctionMilestones(input: AuctionMilestoneInput): AuctionMilestoneComputation {
  const status = normalizeAuctionStatus(input.status);
  const paid = Boolean(
    input.orders?.some((order) => Boolean(order.paidAt)) ||
      status === "SETTLED" ||
      input.resultPhase === "WINNER_PAID_AWAITING_SELLER",
  );
  const waiting = Boolean(
    input.orders?.some((order) => order.status.toLowerCase() === "pendingpayment") ||
      (input.resultPhase && ["AWAITING_WINNER_PAYMENT", "AWAITING_RUNNER_UP_PAYMENT"].includes(input.resultPhase)),
  );
  const settledEnd = status === "ENDED" || status === "FAILED" || status === "SETTLED";
  const hasStartedOrEnded = Boolean(
    input.startedAt || input.endedAt || input.orders?.some((order) => order.paymentFailed),
  );
  const failedBeforeStart = status === "FAILED" && !hasStartedOrEnded;

  const stage = failedBeforeStart
    ? 0
    : paid
      ? 4
      : settledEnd
        ? waiting && status !== "FAILED"
          ? 3
          : 2
        : status === "RUNNING"
          ? 1
          : 0;

  let badgeLabel = MILESTONE_DEFS[stage].label;
  if (status === "SCHEDULED") badgeLabel = "Đã duyệt, chờ bắt đầu";
  if (status === "CANCELLED") badgeLabel = input.rejected ? "Bị staff từ chối" : "Đã hủy";
  if (status === "DRAFT") badgeLabel = "Bản nháp";
  if (status === "ENDED" && input.secondChanceStatus?.toLowerCase() === "pending") {
    badgeLabel = "Chờ người kế tiếp nhận lời";
  }
  if (status === "FAILED") {
    badgeLabel = input.orders?.some((order) => order.paymentFailed)
      ? "Thanh toán thất bại"
      : !input.approvedAt && !input.startedAt && !input.endedAt
        ? "Không được duyệt"
        : "Phiên không thành công";
  }

  const interrupted = status === "CANCELLED" || status === "DRAFT" || failedBeforeStart;
  const scheduled = status === "SCHEDULED";

  const steps = MILESTONE_DEFS.map((step, index): AuctionMilestoneStep => {
    const isCurrent = index === stage && !interrupted && !scheduled;
    const isDone = !isCurrent && (index < stage || (index === 0 && (scheduled || Boolean(input.startedAt))));
    return {
      label: step.label,
      icon: step.icon,
      isCurrent,
      isDone,
    };
  });

  return { badgeLabel, steps };
}
