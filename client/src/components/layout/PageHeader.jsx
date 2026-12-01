export function PageHeader({ title, description }) {
  return (
    <div className="mb-8 max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-2 text-muted">{description}</p>}
    </div>
  );
}
