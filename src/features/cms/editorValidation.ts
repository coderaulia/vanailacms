import type { BlogPost, HomeBlock, LandingPage, PageSection, PortfolioProject } from '@/features/cms/types';
import { asSafeAssetUrl, asSafeBaseUrl, asSafeHref } from '@/features/cms/validators';

export type EditorValidationIssue = {
  path: string;
  message: string;
};

function isBlank(value: string | null | undefined) {
  return !value || value.trim().length === 0;
}

function hasInvalidSlugChars(value: string) {
  return !/^[a-z0-9-]+$/.test(value);
}

function pushRequired(
  issues: EditorValidationIssue[],
  path: string,
  value: string | null | undefined,
  label: string
) {
  if (isBlank(value)) {
    issues.push({ path, message: `${label} is required.` });
  }
}

/** The server empties an address it does not accept, so say so before saving. */
function pushBadAddress(
  issues: EditorValidationIssue[],
  path: string,
  value: string | null | undefined,
  title: string,
  kind: 'link' | 'picture' | 'full' = 'link'
) {
  if (isBlank(value)) return;
  const check = kind === 'link' ? asSafeHref : kind === 'picture' ? asSafeAssetUrl : asSafeBaseUrl;
  if (check(value)) return;
  const start = kind === 'full' ? 'https://' : '/ or https://';
  issues.push({ path, message: `${title} must start with ${start}` });
}

function validateSeo(
  issues: EditorValidationIssue[],
  pathPrefix: string,
  seo: {
    metaTitle: string;
    metaDescription: string;
    slug: string;
    canonical?: string;
    socialImage?: string;
  },
  needsSlug = true
) {
  pushBadAddress(issues, `${pathPrefix}.canonical`, seo.canonical, 'Canonical URL', 'full');
  pushBadAddress(issues, `${pathPrefix}.socialImage`, seo.socialImage, 'Social image address', 'picture');
  pushRequired(issues, `${pathPrefix}.metaTitle`, seo.metaTitle, 'Meta title');
  pushRequired(issues, `${pathPrefix}.metaDescription`, seo.metaDescription, 'Meta description');
  if (needsSlug) pushRequired(issues, `${pathPrefix}.slug`, seo.slug, 'Slug');

  if (!isBlank(seo.slug) && hasInvalidSlugChars(seo.slug.trim())) {
    issues.push({
      path: `${pathPrefix}.slug`,
      message: 'Slug can only contain lowercase letters, numbers, and hyphens.'
    });
  }
}

function validateSection(issues: EditorValidationIssue[], section: PageSection, index: number) {
  pushRequired(issues, `sections.${index}.heading`, section.heading, 'Section heading');
  pushRequired(issues, `sections.${index}.body`, section.body, 'Section body');
  pushBadAddress(issues, `sections.${index}.ctaHref`, section.ctaHref, `Section ${index + 1} CTA URL`);
  pushBadAddress(issues, `sections.${index}.mediaImage`, section.mediaImage, `Section ${index + 1} image address`, 'picture');
}

function validateSchedule(
  issues: EditorValidationIssue[],
  pathPrefix: string,
  schedule: {
    scheduledPublishAt?: string | null;
    scheduledUnpublishAt?: string | null;
  }
) {
  const withPrefix = (field: 'scheduledPublishAt' | 'scheduledUnpublishAt') =>
    pathPrefix ? `${pathPrefix}.${field}` : field;
  const publishAt = schedule.scheduledPublishAt ? new Date(schedule.scheduledPublishAt).getTime() : null;
  const unpublishAt = schedule.scheduledUnpublishAt ? new Date(schedule.scheduledUnpublishAt).getTime() : null;

  if (publishAt !== null && Number.isNaN(publishAt)) {
    issues.push({ path: withPrefix('scheduledPublishAt'), message: 'Scheduled publish time is invalid.' });
  }
  if (unpublishAt !== null && Number.isNaN(unpublishAt)) {
    issues.push({ path: withPrefix('scheduledUnpublishAt'), message: 'Scheduled unpublish time is invalid.' });
  }
  if (publishAt !== null && unpublishAt !== null && publishAt >= unpublishAt) {
    issues.push({
      path: withPrefix('scheduledUnpublishAt'),
      message: 'Scheduled unpublish time must be after the scheduled publish time.'
    });
  }
}

/** A button is optional, but one with only a label or only an address is a mistake. */
function pushIncompleteLink(
  issues: EditorValidationIssue[],
  path: string,
  name: 'cta' | 'primaryCta' | 'secondaryCta',
  label: string,
  href: string,
  title: string
) {
  if (label.trim() && !href.trim()) issues.push({ path: `${path}.${name}Href`, message: `${title} needs an address.` });
  if (href.trim() && !label.trim()) issues.push({ path: `${path}.${name}Label`, message: `${title} needs a label.` });
}

function validateHomeBlock(issues: EditorValidationIssue[], block: HomeBlock, index: number) {
  pushRequired(issues, `homeBlocks.${index}.id`, block.id, 'Block ID');

  // A switched off block is saved too, so its addresses are checked as well.
  const fields = block as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(fields)) {
    const path = `homeBlocks.${index}.${key}`;
    if (key.endsWith('Href')) pushBadAddress(issues, path, String(value ?? ''), `Block ${index + 1} link`);
    if (key === 'mediaImage') pushBadAddress(issues, path, String(value ?? ''), `Block ${index + 1} picture address`, 'picture');
  }
  if (block.type === 'solutions_grid') {
    block.items.forEach((item, itemIndex) =>
      pushBadAddress(issues, `homeBlocks.${index}.items.${itemIndex}.ctaHref`, item.ctaHref, `Block ${index + 1} card link`)
    );
  }

  if (!block.enabled) {
    return;
  }

  if (block.type === 'hero') {
    pushRequired(issues, `homeBlocks.${index}.titlePrimary`, block.titlePrimary, 'Hero primary title');
    pushRequired(issues, `homeBlocks.${index}.titleAccent`, block.titleAccent, 'Hero accent title');
    pushRequired(issues, `homeBlocks.${index}.description`, block.description, 'Hero description');
    pushRequired(issues, `homeBlocks.${index}.primaryCtaLabel`, block.primaryCtaLabel, 'Hero primary CTA label');
    pushRequired(issues, `homeBlocks.${index}.primaryCtaHref`, block.primaryCtaHref, 'Hero primary CTA URL');
    return;
  }

  if (block.type === 'value_triplet') {
    if (block.items.length === 0) {
      issues.push({ path: `homeBlocks.${index}.items`, message: 'Value triplet needs at least one item.' });
      return;
    }
    block.items.forEach((item, itemIndex) => {
      pushRequired(
        issues,
        `homeBlocks.${index}.items.${itemIndex}.title`,
        item.title,
        'Value item title'
      );
      pushRequired(
        issues,
        `homeBlocks.${index}.items.${itemIndex}.text`,
        item.text,
        'Value item text'
      );
    });
    return;
  }

  if (block.type === 'solutions_grid') {
    pushRequired(issues, `homeBlocks.${index}.heading`, block.heading, 'Solutions heading');
    if (block.items.length === 0) {
      issues.push({ path: `homeBlocks.${index}.items`, message: 'Solutions grid needs at least one card.' });
      return;
    }
    block.items.forEach((item, itemIndex) => {
      pushRequired(
        issues,
        `homeBlocks.${index}.items.${itemIndex}.title`,
        item.title,
        'Solution title'
      );
      pushRequired(
        issues,
        `homeBlocks.${index}.items.${itemIndex}.text`,
        item.text,
        'Solution text'
      );
      pushIncompleteLink(issues, `homeBlocks.${index}.items.${itemIndex}`, 'cta', item.ctaLabel, item.ctaHref, 'Card link');
    });
    return;
  }

  if (block.type === 'why_split') {
    pushRequired(issues, `homeBlocks.${index}.heading`, block.heading, 'Why section heading');
    pushRequired(issues, `homeBlocks.${index}.description`, block.description, 'Why section description');
    if (block.bullets.length === 0) {
      issues.push({ path: `homeBlocks.${index}.bullets`, message: 'Why section needs at least one bullet.' });
      return;
    }
    block.bullets.forEach((item, itemIndex) => {
      pushRequired(
        issues,
        `homeBlocks.${index}.bullets.${itemIndex}.title`,
        item.title,
        'Why bullet title'
      );
      pushRequired(
        issues,
        `homeBlocks.${index}.bullets.${itemIndex}.text`,
        item.text,
        'Why bullet text'
      );
    });
    return;
  }

  if (block.type === 'logo_cloud') {
    pushRequired(issues, `homeBlocks.${index}.heading`, block.heading, 'Logo cloud heading');
    if (block.logos.length === 0) {
      issues.push({ path: `homeBlocks.${index}.logos`, message: 'Logo cloud needs at least one logo label.' });
    }
    pushIncompleteLink(issues, `homeBlocks.${index}`, 'primaryCta', block.primaryCtaLabel, block.primaryCtaHref, 'Primary button');
    pushIncompleteLink(issues, `homeBlocks.${index}`, 'secondaryCta', block.secondaryCtaLabel, block.secondaryCtaHref, 'Secondary button');
    return;
  }

  if (block.type === 'primary_cta') {
    pushRequired(issues, `homeBlocks.${index}.heading`, block.heading, 'Primary CTA heading');
    pushRequired(issues, `homeBlocks.${index}.ctaLabel`, block.ctaLabel, 'Primary CTA button label');
    pushRequired(issues, `homeBlocks.${index}.ctaHref`, block.ctaHref, 'Primary CTA button URL');
  }
}

export function validateBlogEditor(post: BlogPost) {
  const issues: EditorValidationIssue[] = [];
  pushRequired(issues, 'title', post.title, 'Title');
  pushRequired(issues, 'author', post.author, 'Author');
  pushRequired(issues, 'content', post.content, 'Content');
  validateSeo(issues, 'seo', post.seo);
  validateSchedule(issues, '', post);
  return issues;
}

export function validatePageEditor(page: LandingPage) {
  const issues: EditorValidationIssue[] = [];
  pushRequired(issues, 'title', page.title, 'Title');
  pushRequired(issues, 'navLabel', page.navLabel, 'Nav label');
  // The home page lives at the root of the site, so it has no slug.
  validateSeo(issues, 'seo', page.seo, page.id !== 'home');
  validateSchedule(issues, '', page);

  if (page.id === 'home') {
    const blocks = page.homeBlocks ?? [];
    if (blocks.length === 0) {
      issues.push({ path: 'homeBlocks', message: 'Homepage requires at least one block.' });
      return issues;
    }

    const ids = new Set<string>();
    blocks.forEach((block, index) => {
      if (block.id && ids.has(block.id)) {
        issues.push({ path: `homeBlocks.${index}.id`, message: 'Block ID must be unique.' });
      }
      if (block.id) ids.add(block.id);
      validateHomeBlock(issues, block, index);
    });
    return issues;
  }

  if (page.sections.length === 0) {
    issues.push({ path: 'sections', message: 'Page requires at least one section.' });
    return issues;
  }

  page.sections.forEach((section, index) => {
    validateSection(issues, section, index);
  });

  return issues;
}

export function validatePortfolioEditor(project: PortfolioProject) {
  const issues: EditorValidationIssue[] = [];
  pushRequired(issues, 'title', project.title, 'Title');
  pushRequired(issues, 'summary', project.summary, 'Summary');
  pushRequired(issues, 'challenge', project.challenge, 'Challenge');
  pushRequired(issues, 'solution', project.solution, 'Solution');
  pushRequired(issues, 'outcome', project.outcome, 'Outcome');
  pushRequired(issues, 'clientName', project.clientName, 'Client name');
  pushRequired(issues, 'serviceType', project.serviceType, 'Service type');
  pushBadAddress(issues, 'projectUrl', project.projectUrl, 'Project URL');
  pushBadAddress(issues, 'coverImage', project.coverImage, 'Cover image address', 'picture');
  validateSeo(issues, 'seo', project.seo);
  validateSchedule(issues, '', project);
  return issues;
}

export function toFieldErrorMap(issues: EditorValidationIssue[]) {
  return issues.reduce<Record<string, string>>((acc, issue) => {
    if (!acc[issue.path]) {
      acc[issue.path] = issue.message;
    }
    return acc;
  }, {});
}

export function formatSavedAtLabel(value: string | null) {
  if (!value) {
    return 'Not saved yet';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Not saved yet';
  }

  return `Saved at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}
