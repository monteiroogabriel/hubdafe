import {
  compareReviewRevisions, profileReviewGroups, serviceReviewGroups,
  type ReviewField, type ReviewRevision,
} from "./review-data";
import styles from "./review.module.css";

function FieldValue({ value, label }: ReviewField) {
  if (typeof value === "string") {
    return value.trim() ? <span className={styles.multiline}>{value}</span>
      : <span className={styles.emptyValue}>Não informado</span>;
  }
  if (!value.length) return <span className={styles.emptyValue}>Nenhum arquivo</span>;

  return <div className={styles.attachments}>
    {value.map(file => {
      if (!file.fileKey) return <span key={file.id} className={styles.emptyValue}>Arquivo indisponível</span>;
      const href = `/api/arquivos/${file.fileKey}`;
      return file.format === "pdf"
        ? <a key={file.id} href={href} className={styles.fileLink}>Baixar PDF para revisão</a>
        : <figure key={file.id}>
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Abrir imagem: ${file.label || label}`}>
            <img src={href} alt={file.label || label} width={200} height={150} loading="lazy" />
          </a>
          {file.label && file.label !== label && <figcaption>{file.label}</figcaption>}
        </figure>;
    })}
  </div>;
}

function FieldList({ fields }: { fields: ReviewField[] }) {
  return <dl className={styles.fields}>
    {fields.map(field => <div key={field.label} className={styles.field}>
      <dt>{field.label}</dt>
      <dd><FieldValue {...field} /></dd>
    </div>)}
  </dl>;
}

export function ReviewDetails({ revision }: { revision: ReviewRevision }) {
  const services = serviceReviewGroups(revision);

  return <>
    {profileReviewGroups(revision).map(group => <section key={group.id}>
      <h2>{group.title}</h2>
      <FieldList fields={group.fields} />
    </section>)}
    <section>
      <h2>Serviços</h2>
      {services.length === 0 && <p>Nenhum serviço informado.</p>}
      {services.map(service => <article key={service.id} className={styles.serviceData}>
        <h3>{service.title || "Serviço sem nome"}</h3>
        <FieldList fields={service.fields} />
      </article>)}
    </section>
  </>;
}

function ComparisonValue({ fields }: { fields: ReviewField[] }) {
  if (fields.length === 0) return <span className={styles.emptyValue}>Não consta nesta versão</span>;
  return fields.length === 1 ? <FieldValue {...fields[0]} /> : <FieldList fields={fields} />;
}

export function ReviewComparison({ approved, pending }: { approved: ReviewRevision; pending: ReviewRevision }) {
  const groups = compareReviewRevisions(approved, pending);

  return (
    <section className={styles.comparison}>
      <h2>Alterações para revisar</h2>
      <p>{groups.length
        ? "Compare a versão aprovada com o que o prestador enviou nesta revisão."
        : "Os dados enviados são iguais aos da versão aprovada."}</p>
      {groups.map(group => <div key={group.id} className={styles.changeGroup}>
        <h3>{group.title || "Serviço sem nome"}</h3>
        {group.changes.map(change => <article key={change.label} className={styles.change}>
          <h4>{change.label}</h4>
          <dl className={styles.comparisonGrid}>
            <div className={styles.before}>
              <dt>Antes · versão aprovada</dt>
              <dd><ComparisonValue fields={change.before} /></dd>
            </div>
            <div className={styles.after}>
              <dt>Depois · versão em revisão</dt>
              <dd><ComparisonValue fields={change.after} /></dd>
            </div>
          </dl>
        </article>)}
      </div>)}
    </section>
  );
}
