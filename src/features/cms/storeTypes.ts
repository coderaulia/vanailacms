export type BlogQueryInput = {
  includeDrafts: boolean;
  q?: string;
  status?: 'all' | 'draft' | 'published' | 'empty-drafts';
  category?: string;
  dateSort?: 'newest' | 'oldest';
  page?: number;
  pageSize?: number;
};

export type PortfolioQueryInput = {
  includeDrafts: boolean;
  q?: string;
  status?: 'all' | 'draft' | 'published' | 'empty-drafts';
  tag?: string;
  featured?: 'all' | 'featured' | 'standard';
  /** 'manual': featured first, then the saved order, as on the public site. */
  dateSort?: 'manual' | 'newest' | 'oldest';
  page?: number;
  pageSize?: number;
};
