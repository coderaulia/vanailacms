import { useTranslations } from 'next-intl';

/** A drawing of the admin's page editor. Shown in the hero until a picture is chosen in the hero block. */
export function AdminPreview() {
  const t = useTranslations('adminPreview');
  const menu = t.raw('menu') as string[];
  const blocks = t.raw('blocks') as string[];
  return (
    <div className="v-mock" role="img" aria-label={t('label')}>
      <div className="v-mock__bar"><i /><i /><i /></div>
      <div className="v-mock__body">
        <div className="v-mock__side">
          {menu.map((name, index) => (
            <span key={name} className={index === 0 ? 'is-on' : undefined}>{name}</span>
          ))}
        </div>
        <div className="v-mock__main">
          <div className="v-mock__top">
            <strong>{t('title')}</strong>
            <b>{t('publish')}</b>
          </div>
          {blocks.map((name, index) => (
            <div key={name} className="v-mock__row">
              <em />
              <span>{name}</span>
              <u className={index === 3 ? undefined : 'is-on'} />
            </div>
          ))}
        </div>
      </div>
      <p className="v-mock__chip">{t('saved')}</p>
    </div>
  );
}
