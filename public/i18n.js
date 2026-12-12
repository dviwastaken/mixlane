const en = {
  library: 'Library', newTab: 'New tab', settings: 'Settings', search: 'Search', order: 'Order',
  sortName: 'Name', sortDate: 'Date', sortRating: 'Rating', cancel: 'Cancel', prev: 'Previous',
  next: 'Next', play: 'Play / pause', speed: 'Speed', rating: 'Rating', autoplay: 'Autoplay',
  mixer: 'Mixer', fullscreen: 'Fullscreen', export: 'Export', remaining: 'Remaining / total',
  open: 'Open', addFolder: 'Add folder', removeFolder: 'Remove', mute: 'Mute', solo: 'Solo',
  auto_off: 'Autoplay off', auto_forward: 'Next clip after end', auto_backward: 'Previous clip after end',
  track: 'Track', closeTab: 'Close', openFiles: 'Open files', recent: 'Recent', reveal: 'Show in folder',
  delete: 'Move to Recycle Bin', confirmDelete: 'Move this clip to the Recycle Bin?',
  extracting: 'Preparing tracks', proxying: 'Building preview', proxyBtn: 'Fix playback',
  codecBanner: 'This video codec cannot play here.', noFfmpeg: 'ffmpeg not found',
  install: 'Install ffmpeg', installing: 'Installing…', retry: 'Retry',
  dropHint: 'Drop files from the library or use Open', dropMiss: 'Dropped file is not in the library',
  // export dialog
  expTitle: 'Export', clipboardOnly: 'Clipboard only', path: 'Output', browse: 'Browse', start: 'Start',
  end: 'End', fromPlayhead: 'Use playhead', targetSize: 'Target size (MB)', modeSize: 'Size', modeQuality: 'Quality',
  modeCopy: 'Keep video', encoder: 'Encoder', audioKbps: 'Audio kbps', twoPass: 'Two-pass', loudnorm: 'Normalize loudness',
  dropMuted: 'Skip muted tracks', alsoClipboard: 'Copy to clipboard', go: 'Export', close: 'Close',
  tracksUsed: 'Tracks in mix', done: 'Done', reveal2: 'Show', phase_pass1: 'Pass 1/2', phase_pass2: 'Pass 2/2', phase_encode: 'Encoding',
  extChanged: 'Saved as', clipFailed: 'Clipboard copy failed', copied: 'Copied',
  // errors
  err_range: 'Start must be before end.', err_duration: 'Nothing to export in this range.',
  err_size: 'Target size is too small for this length.', err_silent: 'Every track is muted.',
  err_pathMissing: 'Choose an output file or Clipboard only.', err_sizeNumber: 'Target size must be a positive number.',
  'err_same-file': 'Output cannot be the source file.', 'err_bad-output': 'Output folder is not valid.',
  'err_encoder-unavailable': 'Encoder not available.', 'err_ffmpeg-missing': 'ffmpeg not found.',
  'err_ffmpeg-failed': 'ffmpeg failed.', 'err_no-output': 'ffmpeg produced no file.', 'err_no-video': 'No video stream.',
  err_generic: 'Something went wrong.', details: 'Details', err_time: 'Use SS, MM:SS or HH:MM:SS.',
  // settings
  setTitle: 'Settings', language: 'Language', keys: 'Shortcuts', pressKeys: 'Press keys…', clickChange: 'Click to change',
  badKey: 'That shortcut can’t be used.', usedBy: 'Already used by', steps: 'Wheel steps', stepVolume: 'Volume',
  stepRating: 'Rating', stepProgress: 'Seek (s)', wheel: 'Mouse wheel on sliders', reset: 'Reset',
  act_playPause: 'Play / pause', act_seekBack: 'Seek back', act_seekForward: 'Seek forward',
  act_seekBackLarge: 'Seek back (large)', act_seekForwardLarge: 'Seek forward (large)', act_prevClip: 'Previous clip',
  act_nextClip: 'Next clip', act_speedDown: 'Slower', act_speedUp: 'Faster', act_fullscreen: 'Fullscreen',
  act_openExport: 'Export', act_toggleLibrary: 'Library',
};

const tr = {
  library: 'Kitaplık', newTab: 'Yeni sekme', settings: 'Ayarlar', search: 'Ara', order: 'Sıra',
  sortName: 'Ad', sortDate: 'Tarih', sortRating: 'Puan', cancel: 'İptal', prev: 'Önceki',
  next: 'Sonraki', play: 'Oynat / duraklat', speed: 'Hız', rating: 'Puan', autoplay: 'Otomatik oynat',
  mixer: 'Mikser', fullscreen: 'Tam ekran', export: 'Dışa aktar', remaining: 'Kalan / toplam',
  open: 'Aç', addFolder: 'Klasör ekle', removeFolder: 'Kaldır', mute: 'Sustur', solo: 'Solo',
  auto_off: 'Otomatik oynatma kapalı', auto_forward: 'Bitince sonraki klip', auto_backward: 'Bitince önceki klip',
  track: 'Kanal', closeTab: 'Kapat', openFiles: 'Dosya aç', recent: 'Son açılanlar', reveal: 'Klasörde göster',
  delete: 'Geri dönüşüm kutusuna taşı', confirmDelete: 'Bu klip geri dönüşüm kutusuna taşınsın mı?',
  extracting: 'Kanallar hazırlanıyor', proxying: 'Önizleme hazırlanıyor', proxyBtn: 'Oynatmayı düzelt',
  codecBanner: 'Bu video kodeği burada oynatılamıyor.', noFfmpeg: 'ffmpeg bulunamadı',
  install: 'ffmpeg kur', installing: 'Kuruluyor…', retry: 'Yeniden dene',
  dropHint: 'Kitaplıktan dosya bırakın ya da Aç’ı kullanın', dropMiss: 'Bırakılan dosya kitaplıkta yok',
  expTitle: 'Dışa aktar', clipboardOnly: 'Yalnızca panoya', path: 'Çıktı', browse: 'Gözat', start: 'Başlangıç',
  end: 'Bitiş', fromPlayhead: 'Oynatma konumu', targetSize: 'Hedef boyut (MB)', modeSize: 'Boyut', modeQuality: 'Kalite',
  modeCopy: 'Videoyu koru', encoder: 'Kodlayıcı', audioKbps: 'Ses kbps', twoPass: 'Çift geçiş', loudnorm: 'Ses seviyesini dengele',
  dropMuted: 'Sessiz kanalları atla', alsoClipboard: 'Panoya kopyala', go: 'Dışa aktar', close: 'Kapat',
  tracksUsed: 'Karışımdaki kanallar', done: 'Bitti', reveal2: 'Göster', phase_pass1: 'Geçiş 1/2', phase_pass2: 'Geçiş 2/2', phase_encode: 'Kodlanıyor',
  extChanged: 'Şu uzantıyla kaydedildi', clipFailed: 'Panoya kopyalanamadı', copied: 'Kopyalandı',
  err_range: 'Başlangıç bitişten önce olmalı.', err_duration: 'Bu aralıkta dışa aktarılacak bir şey yok.',
  err_size: 'Hedef boyut bu süre için çok küçük.', err_silent: 'Tüm kanallar susturulmuş.',
  err_pathMissing: 'Bir çıktı dosyası seçin ya da Yalnızca panoya’yı işaretleyin.', err_sizeNumber: 'Hedef boyut pozitif bir sayı olmalı.',
  'err_same-file': 'Çıktı kaynak dosya olamaz.', 'err_bad-output': 'Çıktı klasörü geçerli değil.',
  'err_encoder-unavailable': 'Kodlayıcı kullanılamıyor.', 'err_ffmpeg-missing': 'ffmpeg bulunamadı.',
  'err_ffmpeg-failed': 'ffmpeg başarısız oldu.', 'err_no-output': 'ffmpeg dosya üretmedi.', 'err_no-video': 'Video akışı yok.',
  err_generic: 'Bir şeyler ters gitti.', details: 'Ayrıntılar', err_time: 'SS, DD:SS ya da SA:DD:SS kullanın.',
  setTitle: 'Ayarlar', language: 'Dil', keys: 'Kısayollar', pressKeys: 'Tuşlara basın…', clickChange: 'Değiştirmek için tıklayın',
  badKey: 'Bu kısayol kullanılamaz.', usedBy: 'Zaten kullanılıyor:', steps: 'Tekerlek adımı', stepVolume: 'Ses',
  stepRating: 'Puan', stepProgress: 'Atlama (sn)', wheel: 'Kaydırıcılarda fare tekerleği', reset: 'Sıfırla',
  act_playPause: 'Oynat / duraklat', act_seekBack: 'Geri sar', act_seekForward: 'İleri sar',
  act_seekBackLarge: 'Geri sar (büyük)', act_seekForwardLarge: 'İleri sar (büyük)', act_prevClip: 'Önceki klip',
  act_nextClip: 'Sonraki klip', act_speedDown: 'Yavaşlat', act_speedUp: 'Hızlandır', act_fullscreen: 'Tam ekran',
  act_openExport: 'Dışa aktar', act_toggleLibrary: 'Kitaplık',
};

export const dicts = { en, tr };
let lang = 'en';

export function resolveLang(pref) {
  if (pref === 'en' || pref === 'tr') return pref;
  return (navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function setLang(pref) {
  lang = resolveLang(pref);
  document.documentElement.lang = lang;
}

export function t(key) {
  return dicts[lang][key] ?? en[key] ?? key;
}

/** Fill data-i18n (text), data-tip (tooltip + aria-label) and data-ph (placeholder). */
export function applyI18n(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-tip]')) {
    el.title = t(el.dataset.tip);
    el.setAttribute('aria-label', el.title);
  }
  for (const el of root.querySelectorAll('[data-ph]')) el.placeholder = t(el.dataset.ph);
}
