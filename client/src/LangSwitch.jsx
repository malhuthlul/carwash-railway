import { Segmented } from 'antd';
import { useI18n } from './i18n.jsx';

export default function LangSwitch() {
  const { lang, setLang } = useI18n();
  return <Segmented value={lang} onChange={setLang} options={[{ label: 'EN', value: 'en' }, { label: 'عربي', value: 'ar' }]} />;
}
