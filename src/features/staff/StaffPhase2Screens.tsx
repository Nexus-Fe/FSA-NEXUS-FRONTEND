"use client";

import { useState } from "react";
import { Badge, Card, NoData, PageHeading, SectionHeading } from "@/components/ui/Primitives";
import { decideWithdrawal, readWithdrawals, type Withdrawal } from "@/lib/demo/phase2-finance";
import { readDemoState, staffAdminDemoEnabled, writeDemoState } from "@/lib/demo/staff-admin-demo";
import { formatMoney } from "@/lib/presentation";
import { StaffAdminDemoNotice } from "@/widgets/staff-admin-demo/DemoNotice";
import { StaffQueueScreen, StaffReportsScreen } from "./StaffScreens";

type CaseStatus = "PENDING" | "RESOLVED" | "DISMISSED";
type Complaint = { id: string; orderId: string; buyer: string; seller: string; reason: string; videoUrl: string; labelUrl: string; status: CaseStatus; decision?: string };
type ModerationCase = { id: string; productId: string; productName: string; seller: string; reason: string; status: "PENDING" | "BANNED" | "DISMISSED"; decision?: string };

const complaintsInitial: Complaint[] = [
  { id: "RP-001", orderId: "ORD-2401", buyer: "Nguyễn Minh Anh", seller: "Gian hàng Nexus Demo", reason: "Sản phẩm vỡ khi mở kiện", videoUrl: "", labelUrl: "", status: "PENDING" },
  { id: "RP-002", orderId: "ORD-2388", buyer: "Trần Hà", seller: "Gian hàng Nexus Demo", reason: "Giao sai màu", videoUrl: "", labelUrl: "", status: "RESOLVED", decision: "Chấp nhận khiếu nại" },
];
const moderationInitial: ModerationCase[] = [
  { id: "MD-001", productId: "PROD-108", productName: "Tai nghe không dây", seller: "Gian hàng Nexus Demo", reason: "Nghi ngờ hàng nhái", status: "PENDING" },
  { id: "MD-002", productId: "PROD-205", productName: "Sạc dự phòng", seller: "Tech Shop", reason: "Nội dung mô tả không phù hợp", status: "PENDING" },
];

function DemoDecision({ onApprove, onReject, busy = false }: { onApprove: () => void; onReject: () => void; busy?: boolean }) {
  return <div className="action-row"><button type="button" className="button button-primary button-small" disabled={busy} onClick={onApprove}>Chấp nhận</button><button type="button" className="button button-secondary button-small" disabled={busy} onClick={onReject}>Từ chối</button></div>;
}

export function StaffWithdrawalsScreen() {
  const [items, setItems] = useState(readWithdrawals);
  const [selectedId, setSelectedId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const selected: Withdrawal | undefined = items.find((item) => item.id === selectedId);

  function decide(status: "APPROVED" | "REJECTED") {
    setError(""); setSaved("");
    try {
      setItems(decideWithdrawal(selectedId, status, reason));
      setSaved(status === "APPROVED" ? "Đã duyệt yêu cầu trong demo local." : "Đã từ chối yêu cầu trong demo local.");
      setReason("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể xử lý yêu cầu."); }
  }

  if (!staffAdminDemoEnabled) return <StaffQueueScreen queue="withdrawals" />;
  return <>
    <PageHeading overline="Nghiệp vụ Staff" title="Duyệt yêu cầu rút tiền" description="Đối chiếu người nhận và quyết định yêu cầu rút của Seller." />
    <StaffAdminDemoNotice />
    <div className="split"><Card><SectionHeading title="Hàng duyệt" />{items.length ? items.map((item) => <button type="button" className="info-row" key={item.id} aria-pressed={selectedId === item.id} onClick={() => { setSelectedId(item.id); setReason(""); setError(""); setSaved(""); }}><span><strong>{item.id}</strong><br />{item.sellerName} · {formatMoney(item.amount)}</span><Badge>{item.status}</Badge></button>) : <NoData title="Chưa có yêu cầu rút" />}</Card>
      <Card className="card-pad"><SectionHeading title="Chi tiết yêu cầu" />{selected ? <><div className="info-row"><span>Số tiền</span><strong>{formatMoney(selected.amount)}</strong></div><div className="info-row"><span>Ngân hàng</span><strong>{selected.bankCode}</strong></div><div className="info-row"><span>Tài khoản</span><strong>{selected.accountNumber}</strong></div><div className="info-row"><span>Chủ tài khoản</span><strong>{selected.accountHolderName}</strong></div><div className="info-row"><span>Trạng thái</span><Badge>{selected.status}</Badge></div>{selected.reason && <p>Lý do: {selected.reason}</p>}{selected.status === "PENDING" && <><label className="field-wrap">Lý do quyết định<textarea className="textarea-field" value={reason} onChange={(event) => setReason(event.target.value)} /></label><DemoDecision onApprove={() => decide("APPROVED")} onReject={() => decide("REJECTED")} /></>}{error && <p role="alert" className="notice">{error}</p>}{saved && <p role="status" className="form-success">{saved}</p>}</> : <NoData title="Chọn yêu cầu để xem" />}</Card></div>
    <p className="status-note">Demo không kiểm tra CCCD hoặc chuyển khoản ngân hàng. BE cần API danh sách, xác minh danh tính và trạng thái quyết toán.</p>
  </>;
}

export function StaffReportsPhase2Screen() {
  const [items, setItems] = useState(() => readDemoState("phase2-complaints", complaintsInitial));
  const [selectedId, setSelectedId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const selected = items.find((item) => item.id === selectedId);

  function decide(status: "RESOLVED" | "DISMISSED") {
    if (!reason.trim()) { setError("Vui lòng nhập lý do quyết định."); return; }
    const next = items.map((item) => item.id === selectedId ? { ...item, status, decision: reason.trim() } : item);
    setItems(next); writeDemoState("phase2-complaints", next); setError(""); setReason("");
  }

  if (!staffAdminDemoEnabled) return <StaffReportsScreen />;
  return <>
    <PageHeading overline="Nghiệp vụ Staff" title="Xử lý báo cáo & khiếu nại" description="Xem bằng chứng và ghi nhận quyết định phân xử." />
    <StaffAdminDemoNotice />
    <div className="split"><Card><SectionHeading title="Hồ sơ khiếu nại" />{items.map((item) => <button type="button" className="info-row" key={item.id} aria-pressed={selectedId === item.id} onClick={() => { setSelectedId(item.id); setError(""); }}><span><strong>{item.id} · {item.orderId}</strong><br />{item.reason}</span><Badge>{item.status}</Badge></button>)}</Card>
      <Card className="card-pad"><SectionHeading title="Bằng chứng và quyết định" />{selected ? <><div className="info-row"><span>Buyer</span><strong>{selected.buyer}</strong></div><div className="info-row"><span>Seller</span><strong>{selected.seller}</strong></div><div className="info-row"><span>Lý do</span><strong>{selected.reason}</strong></div><div className="info-row"><span>Video unbox</span><strong>{selected.videoUrl ? <a href={selected.videoUrl} target="_blank" rel="noopener noreferrer">Xem video</a> : "Chưa có tệp thật"}</strong></div><div className="info-row"><span>Ảnh tem vận đơn</span><strong>{selected.labelUrl ? <a href={selected.labelUrl} target="_blank" rel="noopener noreferrer">Xem ảnh</a> : "Chưa có tệp thật"}</strong></div>{selected.decision && <p>Quyết định: {selected.decision}</p>}{selected.status === "PENDING" && <><label className="field-wrap">Lý do phân xử<textarea className="textarea-field" value={reason} onChange={(event) => setReason(event.target.value)} /></label><DemoDecision onApprove={() => decide("RESOLVED")} onReject={() => decide("DISMISSED")} /></>}{error && <p role="alert" className="notice">{error}</p>}</> : <NoData title="Chọn khiếu nại để xem" />}</Card></div>
    <p className="status-note">Quyết định demo không hoàn tiền, khóa escrow hoặc trừ điểm uy tín. Những thay đổi đó cần BE thực hiện và trả kết quả.</p>
  </>;
}

export function StaffModerationScreen() {
  const [items, setItems] = useState(() => readDemoState("phase2-moderation", moderationInitial));
  const [selectedId, setSelectedId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const selected = items.find((item) => item.id === selectedId);

  function decide(status: "BANNED" | "DISMISSED") {
    if (!reason.trim()) { setError("Vui lòng nhập lý do xử lý."); return; }
    const next = items.map((item) => item.id === selectedId ? { ...item, status, decision: reason.trim() } : item);
    setItems(next); writeDemoState("phase2-moderation", next); setError(""); setReason("");
  }

  if (!staffAdminDemoEnabled) return <StaffQueueScreen queue="moderation" />;
  return <>
    <PageHeading overline="Nghiệp vụ Staff" title="Kiểm duyệt sản phẩm" description="Xem báo cáo vi phạm và ghi nhận quyết định." />
    <StaffAdminDemoNotice />
    <div className="split"><Card><SectionHeading title="Hàng kiểm duyệt" />{items.map((item) => <button type="button" className="info-row" key={item.id} aria-pressed={selectedId === item.id} onClick={() => { setSelectedId(item.id); setError(""); }}><span><strong>{item.productName}</strong><br />{item.reason}</span><Badge>{item.status}</Badge></button>)}</Card>
      <Card className="card-pad"><SectionHeading title="Chi tiết báo cáo" />{selected ? <><div className="info-row"><span>Mã sản phẩm</span><strong>{selected.productId}</strong></div><div className="info-row"><span>Seller</span><strong>{selected.seller}</strong></div><div className="info-row"><span>Lý do báo cáo</span><strong>{selected.reason}</strong></div>{selected.decision && <p>Quyết định: {selected.decision}</p>}{selected.status === "PENDING" && <><label className="field-wrap">Lý do quyết định<textarea className="textarea-field" value={reason} onChange={(event) => setReason(event.target.value)} /></label><div className="action-row"><button type="button" className="button button-primary button-small" onClick={() => decide("BANNED")}>Khóa sản phẩm</button><button type="button" className="button button-secondary button-small" onClick={() => decide("DISMISSED")}>Bác báo cáo</button></div></>}{error && <p role="alert" className="notice">{error}</p>}</> : <NoData title="Chọn báo cáo để xem" />}</Card></div>
    <p className="status-note">Demo không ẩn sản phẩm khỏi catalog, trừ điểm uy tín hoặc gửi email. Cần API kiểm duyệt từ BE để kích hoạt thật.</p>
  </>;
}
