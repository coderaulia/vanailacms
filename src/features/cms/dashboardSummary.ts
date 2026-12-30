import { getAdminAuditLogs, type AdminAuditLogEntry } from './adminAuth';
import { getAnalyticsSummary, type AnalyticsSummary } from './analyticsStore';
import { getContentHealthReport } from './contentHealth';
import * as contentStore from './contentStore';
import { getDefaultContent } from './defaultContent';
import {
  getBlogPostPublicationLabel,
  getLandingPagePublicationLabel,
  getPortfolioProjectPublicationLabel,
  isBlogPostLive,
  isPageLive,
  isPortfolioProjectLive
} from './publicationState';
import type { BlogPost, ContentHealthReport, LandingPage, PortfolioProject, SiteSettings } from './types';

export type ChecklistItem = {
  id: string;
  label: string;
  done: boolean;
  detail: string;
};

export type ScheduledContentItem = {
  id: string;
  title: string;
  path: string;
  type: 'page' | 'blog_post' | 'portfolio_project';
  publishAt: string | null;
  unpublishAt: string | null;
  statusLabel: string;
};

export type DashboardSummary = {
  pages: LandingPage[];
  blogPosts: BlogPost[];
  portfolioProjects: PortfolioProject[];
  checklist: ChecklistItem[];
  scheduled: ScheduledContentItem[];
  auditLogs: AdminAuditLogEntry[];
  analytics: AnalyticsSummary;
  health: ContentHealthReport;
};

/** The share picture the project ships with, or a stand-in: neither is the site's own. */
function placeholderAsset(value: string) {
  // A stored address may have been made into a full one, so compare the path.
  const path = URL.canParse(value, 'http://site') ? new URL(value, 'http://site').pathname : value;
  return path === '/og-default.jpg' || /placehold\.co|localhost:3000/i.test(value);
}

export function buildChecklist(settings: SiteSettings, pages: LandingPage[], posts: BlogPost[], projects: PortfolioProject[]): ChecklistItem[] {
  const siteUrlDone = Boolean(settings.baseUrl) && !/localhost|example\.com/i.test(settings.baseUrl);
  const email = settings.contact.emailValue;
  const emailDone = Boolean(email) && !/example\.com|example\.local/i.test(email);
  const ogDone = Boolean(settings.defaultOgImage) && !placeholderAsset(settings.defaultOgImage);

  const seoMissing = [
    settings.seo.titleTemplate.trim() ? '' : 'add a title template',
    settings.seo.defaultMetaDescription.trim() ? '' : 'add a default description',
    settings.seo.defaultNoIndex ? 'let search engines index the site' : ''
  ].filter(Boolean);

  const home = pages.find((page) => page.id === 'home');
  const sample = getDefaultContent().pages.home.seo;
  const homeDone =
    Boolean(home) &&
    home?.seo.metaTitle !== sample.metaTitle &&
    home?.seo.metaDescription !== sample.metaDescription &&
    !/example/i.test(settings.siteName);

  const live =
    pages.filter((page) => isPageLive(page)).length +
    posts.filter((post) => isBlogPostLive(post)).length +
    projects.filter((project) => isPortfolioProjectLive(project)).length;

  return [
    {
      id: 'site-url',
      label: 'Set the production site URL',
      done: siteUrlDone,
      detail: siteUrlDone
        ? settings.baseUrl
        : `Enter the address of the live site in Settings. It is ${settings.baseUrl ? `now ${settings.baseUrl}` : 'still empty'}.`
    },
    {
      id: 'contact-email',
      label: 'Confirm the public contact email',
      done: emailDone,
      detail: emailDone ? email : `Enter your own contact email in Settings. It is ${email ? `now ${email}` : 'still empty'}.`
    },
    {
      id: 'default-og',
      label: 'Upload a real Open Graph image',
      done: ogDone,
      detail: ogDone ? settings.defaultOgImage : 'Upload your own social share image in Settings, under SEO.'
    },
    {
      id: 'seo-defaults',
      label: 'Review SEO and social defaults',
      done: seoMissing.length === 0,
      detail: seoMissing.length === 0
        ? 'Title template and default description are set, and indexing is allowed.'
        : `In Settings, under SEO: ${seoMissing.join(', ')}.`
    },
    {
      id: 'homepage-copy',
      label: 'Review homepage SEO copy',
      done: homeDone,
      detail: homeDone
        ? 'The homepage has its own meta title and description.'
        : 'Replace the sample meta title and description of the homepage with your own.'
    },
    {
      id: 'first-publish',
      label: 'Publish at least one client-ready content item',
      done: live > 0,
      detail: live > 0 ? `Published now: ${live}.` : 'Publish a page, post or portfolio project.'
    }
  ];
}

function buildScheduledItems(pages: LandingPage[], posts: BlogPost[], projects: PortfolioProject[]): ScheduledContentItem[] {
  return [
    ...pages
      .filter((page) => page.scheduledPublishAt || page.scheduledUnpublishAt)
      .map((page) => ({
        id: page.id,
        title: page.title,
        path: page.id === 'home' ? '/' : `/${page.seo.slug}`,
        type: 'page' as const,
        publishAt: page.scheduledPublishAt ?? null,
        unpublishAt: page.scheduledUnpublishAt ?? null,
        statusLabel: getLandingPagePublicationLabel(page)
      })),
    ...posts
      .filter((post) => post.scheduledPublishAt || post.scheduledUnpublishAt)
      .map((post) => ({
        id: post.id,
        title: post.title,
        path: `/blog/${post.seo.slug}`,
        type: 'blog_post' as const,
        publishAt: post.scheduledPublishAt ?? null,
        unpublishAt: post.scheduledUnpublishAt ?? null,
        statusLabel: getBlogPostPublicationLabel(post)
      })),
    ...projects
      .filter((project) => project.scheduledPublishAt || project.scheduledUnpublishAt)
      .map((project) => ({
        id: project.id,
        title: project.title,
        path: `/portfolio/${project.seo.slug}`,
        type: 'portfolio_project' as const,
        publishAt: project.scheduledPublishAt ?? null,
        unpublishAt: project.scheduledUnpublishAt ?? null,
        statusLabel: getPortfolioProjectPublicationLabel(project)
      }))
  ].sort((a, b) => {
    const aTime = a.publishAt || a.unpublishAt || '';
    const bTime = b.publishAt || b.unpublishAt || '';
    return aTime > bTime ? 1 : -1;
  });
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const [pagesMap, blogPosts, portfolioProjects, settings, auditLogs, analytics, health] = await Promise.all([
    contentStore.getPages(),
    contentStore.getBlogPosts(true),
    contentStore.getPortfolioProjects(true),
    contentStore.getSettings(),
    getAdminAuditLogs(8),
    getAnalyticsSummary(30),
    getContentHealthReport()
  ]);

  const pages = Object.values(pagesMap);
  return {
    pages,
    blogPosts,
    portfolioProjects,
    checklist: buildChecklist(settings, pages, blogPosts, portfolioProjects),
    scheduled: buildScheduledItems(pages, blogPosts, portfolioProjects),
    auditLogs,
    analytics,
    health
  };
}
