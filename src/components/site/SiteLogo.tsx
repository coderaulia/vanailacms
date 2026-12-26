import { siteProfile } from '@/config/site-profile';
import { Link } from '@/i18n/navigation';

/** The uploaded logo, or a mark with the site's name until there is one. */
export function SiteLogo({ siteName, logo }: { siteName: string; logo: string }) {
  return (
    <Link href="/" className="v-logo" aria-label={siteName}>
      {logo ? (
        <img src={logo} alt="" decoding="async" />
      ) : (
        <>
          <span className="v-logo__mark" aria-hidden="true">{siteProfile.brand.mark}</span>
          {siteName}
        </>
      )}
    </Link>
  );
}
