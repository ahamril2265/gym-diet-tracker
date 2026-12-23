/** One line of a Now / New targets table, with the difference underneath. */
export function CompareRow({ label, now, next, diff, unit }: { label: string; now: string; next: string; diff: number; unit: string }) {
  const rounded = Math.round(diff * 10) / 10
  return (
    <tr>
      <th scope="row" className="py-2 text-left font-bold">
        {label}
      </th>
      <td className="py-2 text-right text-muted">{now}</td>
      <td className="py-2 text-right font-extrabold">
        {next}
        {rounded !== 0 && (
          <span className="block text-[11px] font-semibold text-faint">
            {rounded > 0 ? '+' : '−'}
            {Math.abs(rounded).toLocaleString('en-IN')} {unit}
          </span>
        )}
      </td>
    </tr>
  )
}
