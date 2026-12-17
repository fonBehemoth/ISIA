/* UI strings for the EN and RU versions. Ukrainian is the source text: T('…') returns it unchanged on UA pages.
   Placeholders: T('Номер {num} скопійовано', { num }). */
(() => {
  const DICT = {
    en: {
      'об’єкт': 'property', 'об’єкти': 'properties', 'об’єктів': 'properties',
      'спальня': 'bedroom', 'спальні': 'bedrooms', 'спалень': 'bedrooms',
      '{n} млн': '{n}M', '{n} тис.': '{n}K', 'до {v}': 'up to {v}', 'від {v}': 'from {v}',
      'Тип об’єкта': 'Property type', 'Тип інвестицій': 'Investment type',
      'Прибрати фільтр: {v}': 'Remove filter: {v}', 'Очистити все': 'Clear all',
      'Знайдено {v}': '{v} found', 'Показано {a} з {b}': 'Showing {a} of {b}',
      'Слайд {n}': 'Slide {n}',
      'Демо-версія сайту: заявки поки не надсилаються. Зателефонуйте нам або напишіть у Telegram.': 'Site demo: requests are not sent yet. Call us or message us on Telegram.',
      'Надсилаємо…': 'Sending…',
      'Дякуємо! Ми зв’яжемося з вами найближчим часом.': 'Thank you! We will contact you shortly.',
      'Не вдалося надіслати заявку. Зателефонуйте нам або напишіть у Telegram.': 'Could not send the request. Call us or message us on Telegram.',
      'Не вдалося надіслати заявку. Спробуйте ще раз або напишіть нам у Telegram.': 'Could not send the application. Try again or message us on Telegram.',
      'Номер {num} скопійовано': 'Number {num} copied', 'Наш номер: {num}': 'Our number: {num}',
      'Усі фото ({n})': 'All photos ({n})', 'Посилання скопійовано': 'Link copied',
      'Не вдалося скопіювати посилання': 'Could not copy the link', 'Згорнути': 'Show less', 'Читати повністю': 'Read more'
    },
    ru: {
      'об’єкт': 'объект', 'об’єкти': 'объекта', 'об’єктів': 'объектов',
      'спальня': 'спальня', 'спальні': 'спальни', 'спалень': 'спален',
      '{n} млн': '{n} млн', '{n} тис.': '{n} тыс.', 'до {v}': 'до {v}', 'від {v}': 'от {v}',
      'Тип об’єкта': 'Тип объекта', 'Тип інвестицій': 'Тип инвестиций',
      'Прибрати фільтр: {v}': 'Убрать фильтр: {v}', 'Очистити все': 'Очистить всё',
      'Знайдено {v}': 'Найдено {v}', 'Показано {a} з {b}': 'Показано {a} из {b}',
      'Слайд {n}': 'Слайд {n}',
      'Демо-версія сайту: заявки поки не надсилаються. Зателефонуйте нам або напишіть у Telegram.': 'Демо-версия сайта: заявки пока не отправляются. Позвоните нам или напишите в Telegram.',
      'Надсилаємо…': 'Отправляем…',
      'Дякуємо! Ми зв’яжемося з вами найближчим часом.': 'Спасибо! Мы свяжемся с вами в ближайшее время.',
      'Не вдалося надіслати заявку. Зателефонуйте нам або напишіть у Telegram.': 'Не удалось отправить заявку. Позвоните нам или напишите в Telegram.',
      'Не вдалося надіслати заявку. Спробуйте ще раз або напишіть нам у Telegram.': 'Не удалось отправить заявку. Попробуйте ещё раз или напишите нам в Telegram.',
      'Номер {num} скопійовано': 'Номер {num} скопирован', 'Наш номер: {num}': 'Наш номер: {num}',
      'Усі фото ({n})': 'Все фото ({n})', 'Посилання скопійовано': 'Ссылка скопирована',
      'Не вдалося скопіювати посилання': 'Не удалось скопировать ссылку', 'Згорнути': 'Свернуть', 'Читати повністю': 'Читать полностью'
    }
  };
  const lang = document.documentElement.lang || 'uk';
  const dict = DICT[lang] || {};
  window.LANG = lang;
  window.T = (s, vars) => (dict[s] || s).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? vars[k] : m));
  /* one / few / many: Ukrainian and Russian rules; English has one / other. */
  window.PLURAL = (n, one, few, many) => {
    if (lang === 'en') return T(n === 1 ? one : many);
    const a = n % 10, b = n % 100;
    return T(a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many);
  };
})();
