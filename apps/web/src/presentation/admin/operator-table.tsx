import { esAR } from '@/i18n/es-AR';
import type { OperatorSummary } from '@/infrastructure/repositories/operators';

const copy = esAR.admin.operators;

// Table props - org operators and the area names each one belongs to.
type OperatorTableProps = {
  operators: OperatorSummary[];
  areaNamesByUser: Record<string, string[]>;
};

// Operator table - username, name, role, status and areas; empty state when none.
export function OperatorTable({ operators, areaNamesByUser }: OperatorTableProps) {
  if (operators.length === 0) {
    return <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-sm text-muted">{copy.empty}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs uppercase text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.username}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.fullName}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.role}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.status}</th>
            <th scope="col" className="px-3 py-2 font-medium">{copy.columns.areas}</th>
          </tr>
        </thead>
        <tbody>
          {operators.map((operator) => (
            <tr key={operator.id} className="border-b border-line last:border-0">
              <td className="px-3 py-2 font-mono">{operator.username}</td>
              <td className="px-3 py-2">{operator.fullName}</td>
              <td className="px-3 py-2">{esAR.roles[operator.role]}</td>
              <td className="px-3 py-2">{operator.isActive ? copy.active : copy.inactive}</td>
              <td className="px-3 py-2">{(areaNamesByUser[operator.id] ?? []).join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
