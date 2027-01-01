export interface Tool {
  id: string;
  name: string;
  slug: string;
  logo: string;
  website: string;
  description: string;
  categories: string[];
  pricingType: string;
  platforms: string[];
  rating: number | null;
  reviewCount: number;
  features: string[];
  tags: string[];
  isTrending: boolean;
  isFeatured: boolean;
  isNew: boolean;
  verificationStatus: string;
  sourceUrl?: string;
  dataSource?: string;
  dataSourceNote?: string;
  verificationScope?: string;
  lastVerified?: string;
  publishedAt?: string;
  verificationEvidence?: {
    checkedAt?: string;
    homepageReachable?: boolean;
    homepageTitle?: string;
    homepageDescription?: string;
    verifiedFeatures?: string[];
    githubReadmeChecked?: boolean;
    githubReadmeUrl?: string | null;
    aiRelevance?: boolean;
    sourceEvidencePresent?: boolean;
    qualityScore?: number;
    scoreBreakdown?: {
      httpsUrl: boolean;
      homepageReachable: boolean;
      descriptionQuality: boolean;
      aiRelevance: boolean;
      productIdentityMatch: boolean;
      sourceEvidencePresent: boolean;
    };
    publishedAutomatically?: boolean;
    manualRecheck?: {
      checkedAt?: string;
      homepageReachable?: boolean;
      homepageTitle?: string;
      homepageDescription?: string;
      observedFeatures?: string[];
      status?: string;
    };
  };
  seoTitle?: string;
  seoDescription?: string;
}
