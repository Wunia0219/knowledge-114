import { pageHref } from '../page-routes';
import { Icon } from './Icon';
import { BrandMark } from './BrandMark';

export function SiteHeader({ navigation = false, current }: {
  navigation?: boolean; current?: 'activities' | 'downloads';
}) {
  const base = import.meta.env.BASE_URL;
  return <header className={'site-header' + (navigation ? ' public-header' : '')}>
    <a className="site-brand" href={base}>
      <span className="brand-mark"><BrandMark /></span>
      <span><strong>暮光森林</strong><small>學習驛站</small></span>
    </a>
    {navigation && <nav className="public-nav" aria-label="主要導覽">
      <a href={pageHref('activities')} aria-current={current === 'activities' ? 'page' : undefined}>學習活動</a>
      <a className="nav-download" href={base + '#downloads'} aria-current={current === 'downloads' ? 'page' : undefined}><Icon name="download" />素材下載</a>
    </nav>}
  </header>;
}
