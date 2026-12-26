function SectionCard({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-lg border border-gray-200 bg-white p-5 shadow-xs ${className}`}>
      {title && (
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export default SectionCard;
