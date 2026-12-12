import { Segmented } from '@/components/ui/segmented';
import { useI18n } from '@/i18n.jsx';

export default function LangSwitch({ tone = 'light' }) {
  const { lang, setLang } = useI18n();
  return <Segmented tone={tone} value={lang} onChange={setLang} options={[{ label: 'EN', value: 'en' }, { label: 'عربي', value: 'ar' }]} />;
}
