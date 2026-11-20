"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Badge, Card, NoData, PageHeading, SectionHeading } from "@/components/ui/Primitives";
import { ROUTES } from "@/constants/routes";
import { staffAdminDemoEnabled } from "@/lib/demo/staff-admin-demo";
import { createWithdrawal, readWithdrawals, withdrawalBalances } from "@/lib/demo/phase2-finance";
import { formatMoney } from "@/lib/presentation";
import { StaffAdminDemoNotice } from "@/widgets/staff-admin-demo/DemoNotice";

export function BuyerTopUpScreen() {
  return <><div className="crumbs"><Link href={ROUTES.buyer.wallet}>Ví của tôi</Link><span>/</span><span>Nạp tiền</span></div>
    <PageHeading overline="Ví Buyer" title="Nạp tiền vào ví" description="Nạp tiền qua VNPay khi dịch vụ được kích hoạt." />
    <div className="split"><Card className="card-pad"><SectionHeading title="Thông tin nạp tiền" /><label className="field-wrap">Số tiền<input className="field" type="number" min="10000" max="5000000" step="1000" placeholder="Từ 10.000 ₫" disabled /></label><label className="field-wrap">Phương thức<select className="select-field" disabled><option>VNPay</option></select></label><button className="button button-disabled" disabled>Nạp tiền</button><p className="status-note">Tạm khóa thao tác: hệ thống chưa xử lý yêu cầu nạp tiền qua VNPay. Không tạo giao dịch mẫu.</p></Card>
      <Card className="card-pad"><h2>Trạng thái giao dịch</h2><NoData title="Chưa có yêu cầu nạp tiền" /><p>Kết quả chỉ xuất hiện sau khi Gateway xác nhận giao dịch.</p></Card></div>
  </>;
}

export function SellerWalletScreen() {
  const [withdrawals] = useState(readWithdrawals);
  const balance = withdrawalBalances(withdrawals);
  if (staffAdminDemoEnabled) return <>
    <PageHeading overline="Kênh người bán" title="Doanh thu & ví" description="Theo dõi số dư ví doanh thu và các yêu cầu rút tiền." />
    <StaffAdminDemoNotice />
    <div className="grid-3"><Card className="card-pad"><h2>Có thể rút</h2><strong>{formatMoney(balance.available)}</strong></Card><Card className="card-pad"><h2>Đang giữ để rút</h2><strong>{formatMoney(balance.frozen)}</strong></Card><Card className="card-pad"><h2>Đã duyệt rút</h2><strong>{formatMoney(balance.paid)}</strong></Card></div>
    <SectionHeading title="Yêu cầu rút gần đây" action={<Link className="button button-secondary button-small" href={ROUTES.seller.withdrawals}>Xem và tạo yêu cầu</Link>} />
    <Card>{withdrawals.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Mã yêu cầu</th><th>Số tiền</th><th>Ngân hàng</th><th>Trạng thái</th></tr></thead><tbody>{withdrawals.map((item) => <tr key={item.id}><td>{item.id}</td><td>{formatMoney(item.amount)}</td><td>{item.bankCode}</td><td><Badge>{item.status}</Badge></td></tr>)}</tbody></table></div> : <NoData title="Chưa có yêu cầu rút" />}</Card>
  </>;
  return <><PageHeading overline="Kênh người bán" title="Doanh thu & ví" description="Theo dõi số dư khả dụng, tiền đang giữ và lịch sử nhận tiền sau khi đơn hoàn tất." />
    <div className="grid-3"><Card className="card-pad"><h2>Có thể rút</h2><NoData title="Chưa có dữ liệu" /></Card><Card className="card-pad"><h2>Đang giữ</h2><NoData title="Chưa có dữ liệu" /></Card><Card className="card-pad"><h2>Phí nền tảng</h2><NoData title="Chưa có dữ liệu" /></Card></div>
    <SectionHeading title="Lịch sử doanh thu" /><Card><NoData title="Chưa nối dữ liệu doanh thu Seller" /></Card><p className="status-note">Phần ví doanh thu Seller thuộc đợt tiếp theo. <Link href={ROUTES.seller.withdrawals}>Xem yêu cầu rút tiền</Link></p>
  </>;
}

export function SellerWithdrawalsScreen() {
  const [withdrawals, setWithdrawals] = useState(readWithdrawals);
  const [amount, setAmount] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const balance = withdrawalBalances(withdrawals);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved("");
    try {
      setWithdrawals(createWithdrawal({ amount: Number(amount), bankCode, accountNumber, accountHolderName }));
      setAmount(""); setBankCode(""); setAccountNumber(""); setAccountHolderName("");
      setSaved("Đã tạo yêu cầu rút trong demo local. Staff có thể xem ở hàng duyệt.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể tạo yêu cầu."); }
  }

  if (staffAdminDemoEnabled) return <>
    <div className="crumbs"><Link href={ROUTES.seller.wallet}>Doanh thu & ví</Link><span>/</span><span>Yêu cầu rút tiền</span></div>
    <PageHeading overline="Kênh người bán" title="Yêu cầu rút tiền" description={`Số dư có thể rút: ${formatMoney(balance.available)}. Tối thiểu 50.000 ₫.`} />
    <StaffAdminDemoNotice />
    <div className="split"><Card className="card-pad"><SectionHeading title="Tài khoản nhận tiền" /><form onSubmit={submit}><div className="form-grid"><label className="field-wrap">Số tiền<input className="field" type="number" min="50000" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label><label className="field-wrap">Mã ngân hàng<input className="field" value={bankCode} onChange={(event) => setBankCode(event.target.value)} required /></label><label className="field-wrap">Số tài khoản<input className="field" inputMode="numeric" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} required /></label><label className="field-wrap">Tên chủ tài khoản<input className="field" value={accountHolderName} onChange={(event) => setAccountHolderName(event.target.value)} required /></label></div><button className="button button-primary" type="submit">Gửi yêu cầu rút</button></form>{error && <p role="alert" className="notice">{error}</p>}{saved && <p role="status" className="form-success">{saved}</p>}</Card>
      <Card className="card-pad"><h2>Số dư đang giữ</h2><strong>{formatMoney(balance.frozen)}</strong><p>Yêu cầu chờ duyệt được chuyển từ số dư khả dụng sang số dư đang giữ trong dữ liệu demo.</p></Card></div>
    <SectionHeading title="Lịch sử yêu cầu" /><Card>{withdrawals.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Mã yêu cầu</th><th>Số tiền</th><th>Tài khoản</th><th>Trạng thái</th><th>Lý do</th></tr></thead><tbody>{withdrawals.map((item) => <tr key={item.id}><td>{item.id}</td><td>{formatMoney(item.amount)}</td><td>{item.bankCode} · {item.accountNumber}</td><td><Badge>{item.status}</Badge></td><td>{item.reason ?? "—"}</td></tr>)}</tbody></table></div> : <NoData title="Chưa có yêu cầu rút" />}</Card>
  </>;
  return <><div className="crumbs"><Link href={ROUTES.seller.wallet}>Doanh thu & ví</Link><span>/</span><span>Yêu cầu rút tiền</span></div>
    <PageHeading overline="Kênh người bán" title="Yêu cầu rút tiền" description="Khoản rút tối thiểu 50.000 ₫. Yêu cầu cần được xác minh Seller và duyệt trước khi chuyển khoản." />
    <div className="split"><Card className="card-pad"><SectionHeading title="Tài khoản nhận tiền" /><div className="form-grid"><label className="field-wrap">Số tiền<input className="field" type="number" min="50000" step="1000" placeholder="Tối thiểu 50.000 ₫" disabled /></label><label className="field-wrap">Ngân hàng<input className="field" placeholder="Mã ngân hàng" disabled /></label><label className="field-wrap">Số tài khoản<input className="field" inputMode="numeric" disabled /></label><label className="field-wrap">Tên chủ tài khoản<input className="field" disabled /></label></div><button className="button button-disabled" disabled>Gửi yêu cầu rút</button><p className="status-note">Luồng rút tiền Seller chưa được kiểm chứng và thuộc đợt tiếp theo.</p></Card>
      <Card className="card-pad"><h2>Lịch sử yêu cầu</h2><NoData title="Chưa có dữ liệu yêu cầu rút" /></Card></div>
  </>;
}
