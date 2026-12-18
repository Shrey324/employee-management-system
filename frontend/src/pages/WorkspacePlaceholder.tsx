interface WorkspacePlaceholderProps {
  title: string;
  description: string;
}

export default function WorkspacePlaceholder({
  title,
  description,
}: WorkspacePlaceholderProps) {
  return (
    <section className="dashboard-placeholder-card">
      <span className="dashboard-eyebrow">WORKSPACE</span>
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}
