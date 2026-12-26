import { ArrowUpRight, ArrowDownRight } from 'lucide-react';

function StatCard({ title, value, change, icon: Icon }) {
  const isPositive = change?.startsWith('+');

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-gray-500">{title}</p>
          <p className="mt-1.5 text-2xl font-semibold text-gray-900 tracking-tight">{value}</p>
        </div>
        {Icon && (
          <div className="rounded-md bg-blue-50 p-2 text-blue-600">
            <Icon size={16} />
          </div>
        )}
      </div>
      {change && (
        <div className={`mt-3 flex items-center gap-1 text-xs font-medium ${isPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
          {isPositive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          <span>{change}</span>
        </div>
      )}
    </div>
  );
}

export default StatCard;
