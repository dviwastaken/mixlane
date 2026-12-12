# Mixlane tasarım yönü: mikser masası

Referans örnek: `docs/design-samples/a2-mikser-boyutlandirilabilir.html` (çalışır, boyutlandırılabilir).
Konu: ShadowPlay/OBS kliplerini izleyip kanalları dengeleyen bir klip aracı. Asıl iş: videoyu izlemek, kanalları ayarlamak, küçük bir kopya dışa aktarmak.

## İlke

Her kontrolün fiziksel bir karşılığı var: fader, tuş, düğme. Renk yalnızca bilgi taşır (kanal kimliği, sinyal seviyesi). Vurgu rengi yok; "yanık" olan şey açık krem kapaktır.

## Renk

| Ad | Hex | Rol |
|---|---|---|
| Graphite | `#1f2326` | zemin (kasa) |
| Well | `#14171a` | çukur: arama kutusu, mikser yuvası, seçili satır |
| Silkscreen | `#cdd2c9` | metin |
| Dim | `#8f9892` | ikincil metin (≈5:1 kontrast) |
| Cap | `#dedfd6` | fader kapağı, aktif sekme, ana düğme, odak halkası, dışa aktar |
| Edge | `#333b40` | kenarlıklar |

Sinyal (yalnızca ölçer, sessize alma, solo, klip uyarısı): yeşil `#5fd068`, kehribar `#f0b43c`, kırmızı `#ee4d3e`.
Kanal bandı (sıra ile atanır): gül `#e27d9b`, turkuaz `#46b5a5`, menekşe `#8b93f2`, taş `#c9c3b0`, gök `#5fb4e6`, erik `#b46fc2`.
Terracotta, krem zemin ve tek parlak vurgu bilerek yok.

shadcn eşlemesi: background=Graphite, card/popover=`#262b2e`, input=Well, border=Edge, primary=Cap, primary-foreground=`#15181a`, muted-foreground=Dim, destructive=kırmızı, ring=Cap.

## Yazı

Tek aile: **Barlow Semi Condensed** (OFL, pakete gömülür, Latin-ext Türkçe karakterler dahil), 400/500/600. Sayılar `tabular-nums`. Ölçek: 11 (ölçek çizgileri), 13 (etiket), 14 (liste), 15 (okuma), 24 (puan). Büyük harf etiket yok. Faz 1'de `tnum` ve ğşıİ doğrulanır; olmazsa Bahnschrift yedek.

## Yerleşim

```
┌ sekmeler ──────────────────────────────────── ⚙ ┐
├────────┬─┬──────────────────────────────────────┤
│        │▒│                                      │
│kitaplık│▒│            VİDEO                     │
│        │▒├──────────────────────────────────────┤
│        │▒│ 0:52 ──────────●───────────── -1:22  │  ← zaman çizelgesi
│        │▒├┈┈┈┈┈┈┈┈┈┈┈┈ tutamaç ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┤
│        │▒│ ⏮ ⏸ ⏭ │ Game  Mic  Discord │ ◔ 8   │  ← mikser masası
│        │▒│ ⟲ 1× ⛶ │ ▮▮▮   ▮▮▮   ▮▮▮    │ [⤓]   │
└────────┴─┴──────────────────────────────────────┘
```

Sola hizalı yapı; mikser şeridi ortada, taşıma solda, puan ve dışa aktar sağda.

## Yeniden boyutlandırma

- İki tutamaç: kitaplık genişliği (dikey), mikser yüksekliği (yatay). `useSplitter` (kendi kancamız; `resizable`/react-resizable-panels yerine: tam ekranda dock'un videonun üstüne binmesi, 120 px altında kapanma ve kompakt kip için tam denetim gerekiyordu).
- Çift tık veya Home: varsayılana döner. Oklar 16 px, Shift+ok 48 px. Boyutlar kalıcı (localStorage).
- Kitaplık: min 190, en çok %45. 120 px altına sürüklenirse kapanır; klasör düğmesi geri açar.
- Mikser: min 124 px, en çok %60. 232 px altında **kompakt kip**: fader'lar yataya döner, kanallar satır olur.
- Sahne alanı kalanı doldurur, video letterbox. Pencere ≥ 720 px kullanılabilir.
- Tam ekran: tutamaçlar kapalı, mikser alttan biner, 2,5 sn sonra gizlenir.

## Hareket

Yalnızca eyleme yanıt: tuş basma, fader sürükleme, ölçer (veri). Sayfa girişi animasyonu yok. `prefers-reduced-motion`: ölçer yumuşatması kapanır.

## Kenar yarıçapı (kademeli)

tuş 6, fader kapağı 4, etiket bandı 3, çukur 8, düğme tam yuvarlak. Tek yarıçap her yerde değil.

## Gözden geçirmede değişenler

1. Kehribar sekme çizgisi ve kitaplık seçimi "tek vurgu rengi" alışkanlığıydı → Cap krem ve Well çukuruna çevrildi. Kehribar yalnızca sinyal.
2. Game kanalı ocre idi, kehribar LED ile karışıyordu → gül.
3. Dim metin 3,8:1'di → 5:1'e açıldı.
4. Orta boşluk → taşıma / şeritler / ana kontroller üçe yayıldı, şeritler ortada.
5. Sabit mikser yüksekliği → boyutlandırılabilir + kompakt kip.

## shadcn bileşen envanteri (Radix tabanı)

| İhtiyaç | Bileşen |
|---|---|
| Bölmeler | kendi `useSplitter` kancası |
| Sekmeler (sürükle sırala, orta tık kapat) | kendi bileşeni (`role=tab`; Radix Tabs sürükleyip sıralamayı desteklemiyor) |
| Fader (dikey/yatay), zaman çizelgesi, hız | `slider` (kapak özel) |
| M / S, otomatik oynat | `toggle` |
| İkon düğmeleri | `button`, `tooltip` (metin yerine) |
| Dışa aktar, ayarlar | `dialog`; ayrıntılar `collapsible`; kip `toggle-group` |
| Geri dönüşüm onayı | `alert-dialog` |
| Sıralama, kodlayıcı | `select` |
| Kitaplık listesi | yerel kaydırma (`scroll-area` yerine, uzun listede `content-visibility`), kendi arama kutusu ve çipler, `context-menu` (satır eylemleri), `alert-dialog` (silme onayı) |
| Hız | `popover` + `slider` |
| Dar pencerede kitaplık | `sheet` |
| Ayarlar | `switch`, `field`, `kbd` |
| İlerleme, boş durum, bildirim | `progress`, `empty`, `sonner` |
| Özel (shadcn'de yok) | puan düğmesi, LED ölçer, zaman çizelgesi işaretleri |

Kullanılmayacaklar: `card` ve benzeri kutu yığınları.
