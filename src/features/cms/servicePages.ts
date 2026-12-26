import type { PageId, ServiceDetailPageId } from './types';

/** The pages listed as cards on /services, and offered as "related services" on a project. */
export const serviceDetailDefaults: Record<ServiceDetailPageId, { label: string; fallbackHref: string }> = {
  'service-website-design': { label: 'Website design', fallbackHref: '/website-design' },
  'service-web-development': { label: 'Web development', fallbackHref: '/web-development' },
  'service-content-seo': { label: 'Content and SEO', fallbackHref: '/content-and-seo' }
};

export const serviceDetailPageIds = Object.keys(serviceDetailDefaults) as ServiceDetailPageId[];

export function isServiceDetailPageId(id: PageId | string): id is ServiceDetailPageId {
  return Object.hasOwn(serviceDetailDefaults, id);
}

export function getFallbackServiceHref(id: ServiceDetailPageId) {
  return serviceDetailDefaults[id].fallbackHref;
}

export function getServiceLabel(id: ServiceDetailPageId) {
  return serviceDetailDefaults[id].label;
}
