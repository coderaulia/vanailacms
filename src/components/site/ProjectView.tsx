import { useTranslations } from 'next-intl';

import type { PortfolioProject } from '@/features/cms/types';
import { Link } from '@/i18n/navigation';

import { Action } from './Action';
import { ProjectGrid } from './listing';
import { Markdown } from './PageSections';

type ProjectViewProps = {
  project: PortfolioProject;
  related: PortfolioProject[];
  services: Array<{ href: string; label: string }>;
};

export function ProjectView({ project, related, services }: ProjectViewProps) {
  const t = useTranslations('portfolio');
  const facts = [
    [t('client'), project.clientName],
    [t('service'), project.serviceType],
    [t('industry'), project.industry]
  ].filter(([, value]) => value);
  const story = [
    [t('challenge'), project.challenge],
    [t('solution'), project.solution],
    [t('outcome'), project.outcome]
  ].filter(([, value]) => value);
  const gallery = project.gallery.filter((picture) => picture && picture !== project.coverImage);

  return (
    <main>
      <section className="v-hero v-hero--page">
        <Link href="/portfolio" className="v-back">{t('name')}</Link>
        <h1 className="v-h1">{project.title}</h1>
        <p className="v-lead">{project.summary}</p>
        {project.projectUrl ? (
          <Action href={project.projectUrl} track={`Project: ${project.title}`} className="v-btn">
            {t('visit')}
          </Action>
        ) : null}
        {project.coverImage ? <img className="v-hero__wide" src={project.coverImage} alt="" /> : null}
      </section>
      <section className="v-sec">
        <dl className="v-facts">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {story.map(([heading, text]) => (
          <div className="v-stack" key={heading}>
            <h2 className="v-h2">{heading}</h2>
            <Markdown>{text}</Markdown>
          </div>
        ))}
        {services.length > 0 ? (
          <nav className="v-tags" aria-label={t('service')}>
            {services.map((service) => (
              <Link key={service.href} href={service.href}>{service.label}</Link>
            ))}
          </nav>
        ) : null}
      </section>
      {gallery.length > 0 ? (
        <section className="v-sec" aria-label={t('gallery')}>
          <div className="v-gallery">
            {gallery.map((picture, index) => (
              <img key={picture} src={picture} alt={`${project.title}, ${index + 1}`} loading="lazy" decoding="async" />
            ))}
          </div>
        </section>
      ) : null}
      {related.length > 0 ? (
        <section className="v-sec" data-theme="tint">
          <h2 className="v-h2">{t('related')}</h2>
          <ProjectGrid projects={related} />
        </section>
      ) : null}
    </main>
  );
}
