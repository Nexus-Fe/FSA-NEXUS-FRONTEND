import type { walletHistoryDisplay } from "./wallet-history-display";

export function WalletHistoryHeaders() {
  return <>
    <th scope="col">Phương thức</th>
    <th scope="col" className="seller-money-cell">Số tiền</th>
    <th scope="col" className="seller-money-cell">Số dư trước</th>
    <th scope="col" className="seller-money-cell">Số dư sau</th>
    <th scope="col" className="seller-money-cell">Biến động ví</th>
  </>;
}

export function WalletHistoryCells({ entry }: { entry: ReturnType<typeof walletHistoryDisplay> }) {
  return <>
    <td>{entry.method}</td>
    <td className="seller-money-cell tabular-nums">{entry.amount}</td>
    <td className="seller-money-cell tabular-nums">{entry.before}</td>
    <td className="seller-money-cell tabular-nums">{entry.after}</td>
    <td className="seller-money-cell tabular-nums">
      {entry.direction ? <span className={`wallet-amount-badge wallet-amount-${entry.direction}`}>{entry.delta}</span> : entry.delta}
    </td>
  </>;
}
