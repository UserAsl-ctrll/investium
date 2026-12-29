import es from '../config/es.json';

/** English is written in the code; Spanish lives in config/es.json, keyed by the English text. */
export type Lang = 'en' | 'es';
let lang: Lang = navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
export const getLang = (): Lang => lang;
export const setLang = (l: Lang): void => { lang = l; document.documentElement.lang = l; };

/** `{0}`, `{1}`... are replaced by the extra arguments. */
export const t = (text: string, ...args: (string | number)[]): string =>
  ((lang === 'es' && (es as Record<string, string>)[text]) || text).replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)]));
