"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge, Card, NoData, PageHeading, SectionHeading } from "@/components/ui/Primitives";
import { ROUTES } from "@/constants/routes";
import { readWithdrawals } from "@/lib/demo/phase2-finance";
import { readDemoState, staffAdminDemoEnabled, writeDemoState } from "@/lib/demo/staff-admin-demo";
import { formatMoney } from "@/lib/presentation";
import { StaffAdminDemoNotice } from "@/widgets/staff-admin-demo/DemoNotice";
import { AdminAuditLogScreen, AdminContractScreen } from "./AdminScreens";

type Coupon = { code: string; discountType: "FIXED" | "PERCENT"; value: number; minOrderValue: number; maxDiscountAmount: number; totalUsageLimit: number; expiresAt: string; status: "ACTIVE" | "PAUSED" };
const couponsInitial: Coupon[] = [
  { code: "SALE50K", discountType: "FIXED", value: 50_000, minOrderValue: 200_000, maxDiscountAmount: 50_000, totalUsageLimit: 100, expiresAt: "2026-12-31", status: "ACTIVE" },
];
const emptyCoupon: Coupon = { code: "", discountType: "FIXED", value: 0, minOrderValue: 0, maxDiscountAmount: 0, totalUsageLimit: 1, expiresAt: "", status: "ACTIVE" };

export function AdminCouponsScreen() {
  const [items, setItems] = useState(() => readDemoState("phase2-coupons", couponsInitial));
  const [form, setForm] = useState<Coupon>(emptyCoupon);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSaved("");
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) { setError("Mã phải có 3–30 ký tự chữ in hoa, số, gạch ngang hoặc gạch dưới."); return; }
    if (items.some((item) => item.code === code)) { setError("Mã giảm giá đã tồn tại trong demo."); return; }
    if (form.value <= 0 || form.minOrderValue < 0 || form.totalUsageLimit < 1 || (form.discountType === "PERCENT" && form.value > 100)) { setError("Kiểm tra lại mức giảm, đơn tối thiểu và số lượt sử dụng."); return; }
    if (!form.expiresAt || form.expiresAt < new Date().toISOString().slice(0, 10)) { setError("Ngày hết hạn phải từ hôm nay trở đi."); return; }
    const next = [{ ...form, code }, ...items]; setItems(next); writeDemoState("phase2-coupons", next); setForm(emptyCoupon); setSaved("Đã tạo mã giảm giá trong demo local.");
  }

  function toggle(code: string) {
    const next = items.map((item) => item.code === code ? { ...item, status: item.status === "ACTIVE" ? "PAUSED" as const : "ACTIVE" as const } : item);
    setItems(next); writeDemoState("phase2-coupons", next);
  }

  if (!staffAdminDemoEnabled) return <AdminContractScreen screen="coupons" />;
  return <>
    <PageHeading overline="Không gian quản trị" title="Mã giảm giá toàn sàn" description="Tạo và tạm dừng mã khuyến mãi cho bản demo Phase 2." />
    <StaffAdminDemoNotice />
    <Card className="card-pad"><SectionHeading title="Tạo mã giảm giá" /><form onSubmit={submit}><div className="form-grid"><label className="field-wrap">Mã coupon<input className="field" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} required /></label><label className="field-wrap">Loại giảm<select className="select-field" value={form.discountType} onChange={(event) => setForm({ ...form, discountType: event.target.value as Coupon["discountType"] })}><option value="FIXED">Số tiền</option><option value="PERCENT">Phần trăm</option></select></label><label className="field-wrap">Mức giảm<input className="field" type="number" min="1" value={form.value || ""} onChange={(event) => setForm({ ...form, value: Number(event.target.value) })} required /></label><label className="field-wrap">Đơn tối thiểu<input className="field" type="number" min="0" value={form.minOrderValue} onChange={(event) => setForm({ ...form, minOrderValue: Number(event.target.value) })} required /></label><label className="field-wrap">Giảm tối đa<input className="field" type="number" min="0" value={form.maxDiscountAmount} onChange={(event) => setForm({ ...form, maxDiscountAmount: Number(event.target.value) })} required /></label><label className="field-wrap">Số lượt phát hành<input className="field" type="number" min="1" value={form.totalUsageLimit} onChange={(event) => setForm({ ...form, totalUsageLimit: Number(event.target.value) })} required /></label><label className="field-wrap">Hết hạn<input className="field" type="date" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} required /></label></div><button className="button button-primary" type="submit">Tạo mã</button></form>{error && <p role="alert" className="notice">{error}</p>}{saved && <p role="status" className="form-success">{saved}</p>}</Card>
    <SectionHeading title="Danh sách mã" /><Card>{items.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Mã</th><th>Mức giảm</th><th>Đơn tối thiểu</th><th>Giới hạn</th><th>Hết hạn</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{items.map((item) => <tr key={item.code}><td>{item.code}</td><td>{item.discountType === "FIXED" ? formatMoney(item.value) : `${item.value}%`}</td><td>{formatMoney(item.minOrderValue)}</td><td>{item.totalUsageLimit}</td><td>{item.expiresAt}</td><td><Badge>{item.status}</Badge></td><td><button type="button" className="button button-secondary button-small" onClick={() => toggle(item.code)}>{item.status === "ACTIVE" ? "Tạm dừng" : "Kích hoạt"}</button></td></tr>)}</tbody></table></div> : <NoData title="Chưa có mã giảm giá" />}</Card>
    <p className="status-note">Coupon demo không áp dụng vào checkout, không giữ lượt dùng và không đồng bộ Seller. BE cần API coupon và quy tắc reserve/release.</p>
  </>;
}

type LedgerLine = { reference: string; account: string; side: "Nợ" | "Có"; amount: number; occurredAt: string };
function ledgerLines(): LedgerLine[] {
  return readWithdrawals().flatMap((item) => {
    const lines: LedgerLine[] = [
      { reference: `${item.id}-HOLD`, account: "Ví khả dụng Seller", side: "Nợ", amount: item.amount, occurredAt: item.createdAt },
      { reference: `${item.id}-HOLD`, account: "Tiền chờ duyệt rút", side: "Có", amount: item.amount, occurredAt: item.createdAt },
    ];
    if (item.status === "APPROVED") lines.push(
      { reference: `${item.id}-PAY`, account: "Tiền chờ duyệt rút", side: "Nợ", amount: item.amount, occurredAt: item.createdAt },
      { reference: `${item.id}-PAY`, account: "Tiền chuyển ngân hàng", side: "Có", amount: item.amount, occurredAt: item.createdAt },
    );
    if (item.status === "REJECTED") lines.push(
      { reference: `${item.id}-RELEASE`, account: "Tiền chờ duyệt rút", side: "Nợ", amount: item.amount, occurredAt: item.createdAt },
      { reference: `${item.id}-RELEASE`, account: "Ví khả dụng Seller", side: "Có", amount: item.amount, occurredAt: item.createdAt },
    );
    return lines;
  });
}

function LedgerTable({ lines }: { lines: LedgerLine[] }) {
  return <Card>{lines.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Thời điểm</th><th>Tham chiếu</th><th>Tài khoản</th><th>Nợ</th><th>Có</th></tr></thead><tbody>{lines.map((line, index) => <tr key={`${line.reference}-${line.side}-${index}`}><td>{new Date(line.occurredAt).toLocaleString("vi-VN")}</td><td>{line.reference}</td><td>{line.account}</td><td>{line.side === "Nợ" ? formatMoney(line.amount) : "—"}</td><td>{line.side === "Có" ? formatMoney(line.amount) : "—"}</td></tr>)}</tbody></table></div> : <NoData title="Chưa có bút toán" />}</Card>;
}

export function AdminLedgerScreen() {
  const [lines] = useState(ledgerLines);
  const totalDebit = lines.filter((line) => line.side === "Nợ").reduce((sum, line) => sum + line.amount, 0);
  const totalCredit = lines.filter((line) => line.side === "Có").reduce((sum, line) => sum + line.amount, 0);
  if (!staffAdminDemoEnabled) return <AdminContractScreen screen="ledger" />;
  return <><PageHeading overline="Không gian quản trị · chỉ đọc" title="Sổ giao dịch" description="Bút toán demo của luồng yêu cầu rút tiền Seller." /><StaffAdminDemoNotice /><div className="grid-3"><Card className="card-pad"><h2>Tổng Nợ</h2><strong>{formatMoney(totalDebit)}</strong></Card><Card className="card-pad"><h2>Tổng Có</h2><strong>{formatMoney(totalCredit)}</strong></Card><Card className="card-pad"><h2>Chênh lệch</h2><strong>{formatMoney(totalDebit - totalCredit)}</strong></Card></div><SectionHeading title="Bút toán" action={<Link className="button button-secondary button-small" href="/admin/ledger/reconciliation/2026-10">Xem kỳ đối soát</Link>} /><LedgerTable lines={lines} /><p className="status-note">Số liệu chỉ tính từ yêu cầu rút demo trong phiên trình duyệt, không phải sổ cái hoặc đối soát ngân hàng thật.</p></>;
}

export function AdminLedgerReconciliationScreen() {
  const id = String(useParams<{ id: string }>().id ?? "");
  const [lines] = useState(ledgerLines);
  const filtered = lines.filter((line) => line.occurredAt.slice(0, 7) === id);
  if (!staffAdminDemoEnabled) return <AdminContractScreen screen="ledger" />;
  return <><div className="crumbs"><Link href={ROUTES.admin.ledger}>Sổ giao dịch</Link><span>/</span><span>Kỳ {id}</span></div><PageHeading overline="Không gian quản trị" title={`Đối soát kỳ ${id}`} description="Chi tiết bút toán demo theo kỳ." /><StaffAdminDemoNotice /><LedgerTable lines={filtered} /><p className="status-note">Chưa có sao kê ngân hàng và API đối soát để xác nhận số dư thực tế.</p></>;
}

type Config = { key: string; label: string; value: string; unit: string };
const configsInitial: Config[] = [
  { key: "platformCommissionPercent", label: "Phí nền tảng", value: "5", unit: "%" },
  { key: "minBidIncrement", label: "Bước giá tối thiểu", value: "20000", unit: "₫" },
  { key: "inventoryHoldMinutes", label: "Thời gian giữ kho", value: "30", unit: "phút" },
];

export function AdminConfigsScreen() {
  const [items, setItems] = useState(() => readDemoState("phase2-configs", configsInitial));
  const [draft, setDraft] = useState(() => readDemoState("phase2-configs", configsInitial));
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim() || draft.some((item) => !Number.isFinite(Number(item.value)) || Number(item.value) <= 0)) { setMessage("Nhập lý do và giá trị dương hợp lệ cho mọi tham số."); return; }
    setItems(draft); writeDemoState("phase2-configs", draft); setReason(""); setMessage("Đã lưu cấu hình trong demo local. Hệ thống thật chưa áp dụng tham số này.");
  }
  if (!staffAdminDemoEnabled) return <AdminContractScreen screen="configs" />;
  return <><PageHeading overline="Không gian quản trị" title="Cấu hình hệ thống" description="Điều chỉnh tham số mẫu cho bản demo Phase 2." /><StaffAdminDemoNotice /><Card className="card-pad"><form onSubmit={save}>{draft.map((item) => <label className="field-wrap" key={item.key}>{item.label} ({item.unit})<input className="field" type="number" min="1" value={item.value} onChange={(event) => setDraft((current) => current.map((config) => config.key === item.key ? { ...config, value: event.target.value } : config))} /></label>)}<label className="field-wrap">Lý do thay đổi<textarea className="textarea-field" value={reason} onChange={(event) => setReason(event.target.value)} /></label><button className="button button-primary" type="submit">Lưu cấu hình demo</button></form>{message && <p role="status" className="notice">{message}</p>}</Card><SectionHeading title="Giá trị đang lưu trong demo" /><Card>{items.map((item) => <div className="info-row" key={item.key}><span>{item.label}</span><strong>{item.value} {item.unit}</strong></div>)}</Card><p className="status-note">Chưa có API cấu hình hoạt động thật hoặc cơ chế áp dụng tham số tới các service.</p></>;
}

export function AdminAuditLogPhase2Screen() {
  const [action, setAction] = useState("");
  const events = [
    { id: "AUD-001", time: "2026-10-29 10:15", actor: "admin.demo@nexus.local", action: "USER_BANNED", target: "User 3333…", reason: "Vi phạm quy định" },
    { id: "AUD-002", time: "2026-10-29 11:42", actor: "staff.demo@nexus.local", action: "SELLER_APPROVED", target: "Seller 2222…", reason: "Hồ sơ hợp lệ" },
    { id: "AUD-003", time: "2026-10-30 08:20", actor: "staff.demo@nexus.local", action: "WITHDRAWAL_APPROVED", target: "WD-002", reason: "Đã đối chiếu" },
  ].filter((item) => !action || item.action.toLowerCase().includes(action.toLowerCase()));
  if (!staffAdminDemoEnabled) return <AdminAuditLogScreen />;
  return <><PageHeading overline="Không gian quản trị · chỉ đọc" title="Nhật ký kiểm toán" description="Tra cứu sự kiện mẫu theo hành động." /><StaffAdminDemoNotice /><Card className="card-pad"><label className="field-wrap">Lọc hành động<input className="field" value={action} onChange={(event) => setAction(event.target.value)} placeholder="Ví dụ: USER_BANNED" /></label></Card><Card>{events.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Thời điểm</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>Lý do</th></tr></thead><tbody>{events.map((item) => <tr key={item.id}><td>{item.time}</td><td>{item.actor}</td><td><Badge>{item.action}</Badge></td><td>{item.target}</td><td>{item.reason}</td></tr>)}</tbody></table></div> : <NoData title="Không có sự kiện phù hợp" />}</Card><p className="status-note">Các dòng trên là dữ liệu mẫu; thao tác ở màn demo khác chưa ghi audit log thật.</p></>;
}

export function AdminSystemHealthScreen() {
  if (!staffAdminDemoEnabled) return <AdminContractScreen screen="system-health" />;
  return <><PageHeading overline="Không gian quản trị · chỉ đọc" title="Tình trạng hệ thống" description="Bố cục giám sát service cho bản demo Phase 2." /><StaffAdminDemoNotice /><Card><div className="table-scroll"><table className="data-table"><thead><tr><th>Service</th><th>Vai trò</th><th>Trạng thái</th><th>Độ trễ</th></tr></thead><tbody>{[["ApiGateway", "Điều phối API"], ["UserService", "Tài khoản"], ["CatalogService", "Sản phẩm"], ["WalletService", "Ví"], ["LogService", "Nhật ký"]].map(([name, role]) => <tr key={name}><td>{name}</td><td>{role}</td><td><Badge tone="slate">Chưa đo</Badge></td><td>—</td></tr>)}</tbody></table></div></Card><p className="status-note">Màn này không gọi health endpoint và không khẳng định service đang khỏe. BE cần API tổng hợp uptime, latency và trạng thái kết nối.</p></>;
}
