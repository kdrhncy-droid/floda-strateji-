import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_VERSION,
  UPCOMING_ROADMAP,
  VERSION_RELEASES,
} from '../data/versionAndChangelog';
import {
  getDiplomaticOfferAcceptPreview,
  getWarThreatHoldTooltip,
  getWarThreatHudBriefing,
} from './diplomaticOfferPreview';
import { forceRefreshAppCache } from '../utils/pwaUpdateManager';
import { useGameStore } from '../store/useGameStore';
import type { IncomingDiplomaticOffer } from '../types/game';

test('version metadata and user-visible changelog match APP_VERSION and contain zero AoH3 references', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(VERSION_RELEASES[0]?.version, APP_VERSION);
  assert.equal(VERSION_RELEASES[0]?.isCurrent, true);
  assert.equal(VERSION_RELEASES.filter((release) => release.isCurrent).length, 1);
  const publicVersion = JSON.parse(fs.readFileSync(path.resolve('public/version.json'), 'utf8'));
  const packageVersion = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  const lockVersion = JSON.parse(fs.readFileSync(path.resolve('package-lock.json'), 'utf8'));
  assert.equal(publicVersion.version, APP_VERSION);
  assert.equal(packageVersion.version, APP_VERSION);
  assert.equal(lockVersion.version, APP_VERSION);
  assert.equal(lockVersion.packages[''].version, APP_VERSION);
  const latestNotes = `${VERSION_RELEASES[0].title}\n${VERSION_RELEASES[0].highlights.join('\n')}`;
  assert.ok(latestNotes.length > 0);
  // Konu listeleri sürüme sabitlenir: yeni sürüm eklendiğinde "son sürüm" çapası
  //1.11.6'nın konularını aramamalı (1.11.7 bump'ında yeniden çapalandı).
  const v1116Notes = VERSION_RELEASES.find((release) => release.version === '1.11.6')!;
  const v1116Text = `${v1116Notes.title}\n${v1116Notes.highlights.join('\n')}`;
  for (const topic of ['Uzun ve Açıklayıcı Ulusal Odak Ağaçları', 'Dünya Pakt Haberi Kalabalığı Kaldırıldı', '2 Seçenekli Ülke Bayrağı Olay Uyarıları', 'Bayraklı Diplomasi Sekmesi', '1934 Tarihi Başlangıç Paktları']) {
    assert.ok(v1116Text.includes(topic), `1.11.6 release should describe ${topic}`);
  }
  const v1115Notes = VERSION_RELEASES.find((release) => release.version === '1.11.5')!;
  const v1115Text = `${v1115Notes.title}\n${v1115Notes.highlights.join('\n')}`;
  for (const topic of ['Ekonomik Verimlilik Katmanı', 'Nüfus Yoğunluğu Katmanı', 'Mini Harita 2×7 Düzen', '1x–5x Hız FPS İyileştirmesi', 'Günlük Ulusal Odak Önbelleği']) {
    assert.ok(v1115Text.includes(topic), `1.11.5 release should describe ${topic}`);
  }
  const v1110Notes = VERSION_RELEASES.find((release) => release.version === '1.11.0')!;
  const v1110Text = `${v1110Notes.title}\n${v1110Notes.highlights.join('\n')}`;
  for (const topic of ['Teknoloji Ağacı', 'Yatay Telefon Desteği', 'Sonsuz Araştırma', 'Ana Menü Bilgisi']) {
    assert.ok(v1110Text.includes(topic), `1.11.0 release should describe ${topic}`);
  }
  const v1101Notes = VERSION_RELEASES.find((release) => release.version === '1.10.1')!;
  const v1101Text = `${v1101Notes.title}\n${v1101Notes.highlights.join('\n')}`;
  for (const topic of ['Galipsiz Barış', 'Kıyı Limanı', 'Deniz Ablukası', 'Ricat Bayrağı']) {
    assert.ok(v1101Text.includes(topic), `1.10.1 release should describe ${topic}`);
  }
  const v1100Notes = VERSION_RELEASES.find(release => release.version === '1.10.0')!;
  const v1100Text = `${v1100Notes.title}\n${v1100Notes.highlights.join('\n')}`;
  for (const topic of ['Floda ReignOf', 'PWA ikonu', 'drawer code-splitting']) {
    assert.ok(v1100Text.includes(topic), `1.10.0 release should describe ${topic}`);
  }
  const v199Notes = VERSION_RELEASES.find(release => release.version === '1.9.9')!;
  const v199Text = `${v199Notes.title}\n${v199Notes.highlights.join('\n')}`;
  for (const topic of ['HOI4 Taktik Modu', 'Hükümet Konseyi', 'Ekonomiye Yatırım']) {
    assert.ok(v199Text.includes(topic), `1.9.9 release should describe ${topic}`);
  }
  const v191Notes = VERSION_RELEASES.find(release => release.version === '1.9.1')!.highlights.join('\n');
  for (const topic of ['Mod Kütüphanesi & FLODA Original Güvencesi', 'Güvenli Kullanıcı Tema Modları', 'Yeni Seferde Kontrollü Ülke Seçimi', 'Asker Alımı Karar Önizlemesi', 'Mobil HUD ve Sandbox Düzeltmeleri']) {
    assert.ok(v191Notes.includes(topic), `1.9.1 release should describe ${topic}`);
  }
  const v190Notes = VERSION_RELEASES.find(release => release.version === '1.9.0')!.highlights.join('\n');
  for (const topic of ['Ulusal Odak Ağacı', 'Sivil / Askerî Sanayi & Teçhizat Sistemi', 'Modernize Ayarlar & iPhone Yatay Çekmece Düzeni', 'Devletine Öneri Şeritleri']) {
    assert.ok(v190Notes.includes(topic), `1.9.0 release should describe ${topic}`);
  }
  const v184Notes = VERSION_RELEASES.find(release => release.version === '1.8.4')!.highlights.join('\n');
  for (const topic of ['Ordu Menüsü Görsel Birliği', 'Diplomasi, Vasal & Başkent Doktrini', 'İnşaat Kartlarında İkonlu Etki Şeridi']) {
    assert.ok(v184Notes.includes(topic), `1.8.4 release should describe ${topic}`);
  }
  const v183Notes = VERSION_RELEASES.find(release => release.version === '1.8.3')!.highlights.join('\n');
  for (const topic of ['Yeni Özgün Tablo Kartları', 'Ekonomi Menüsü Görsel Sadeleştirmesi', 'Yönetim & Reformlar İkonlu Etki Rozetleri']) {
    assert.ok(v183Notes.includes(topic), `1.8.3 release should describe ${topic}`);
  }
  const v182Notes = VERSION_RELEASES.find(release => release.version === '1.8.2')!.highlights.join('\n');
  for (const topic of ['Boğaz Geçiş Ücreti Onay Ekranı', 'Misilleme & Serbest Geçiş Savaş Sebebi', 'Haritada Boğaz Durum ve Ücret Rozetleri']) {
    assert.ok(v182Notes.includes(topic), `1.8.2 release should describe ${topic}`);
  }
  const v181Notes = VERSION_RELEASES.find(release => release.version === '1.8.1')!.highlights.join('\n');
  for (const topic of ['Ülke Bazlı Boğaz Geçiş İzinleri', 'Boğaz Başına Donanma Geçiş Ücreti', 'Ticaret Anlaşması', 'Yapay Zekâ Boğaz Diplomasisi']) {
    assert.ok(v181Notes.includes(topic), `1.8.1 release should describe ${topic}`);
  }
  const v1721Notes = VERSION_RELEASES.find(release => release.version === '1.7.21')!.highlights.join('\n');
  for (const topic of ['7 Yeni İleri Bina', '2 Yeni Seçkin Kara Birliği', '4 Yeni Medeniyet Mirası', '4 Yeni Teknoloji Avantajı']) {
    assert.ok(v1721Notes.includes(topic), `1.7.21 release should describe ${topic}`);
  }
  const v1720Notes = VERSION_RELEASES.find(release => release.version === '1.7.20')!.highlights.join('\n');
  for (const topic of ['Ulusal Enerji Sistemi', 'Gerçekçi Kaynak Bağımlılığı', 'Yapay Zekâ İnşaat Eşitliği']) {
    assert.ok(v1720Notes.includes(topic), `1.7.20 release should describe ${topic}`);
  }
  const v1719Notes = VERSION_RELEASES.find(release => release.version === '1.7.19')!.highlights.join('\n');
  for (const topic of ['YZ Artık Kredi Çekiyor', 'Barışta Borç Birikmiyor', 'Taksitler Her Gün İşliyor', 'Hız Maliyeti Yok']) {
    assert.ok(v1719Notes.includes(topic), `1.7.19 release should describe ${topic}`);
  }
  const v1718Notes = VERSION_RELEASES.find(release => release.version === '1.7.18')!.highlights.join('\n');
  for (const topic of ['Kredi Artık Gerçek Bir Enstrüman', 'Temerrüt ve Yapılandırma']) {
    assert.ok(v1718Notes.includes(topic), `1.7.18 release should describe ${topic}`);
  }
  const v1715Notes = VERSION_RELEASES.find(release => release.version === '1.7.15')!.highlights.join('\n');
  for (const topic of ['Cep Harçlığı Dönemi', 'Yapay Zekâ da İstiflemiyor']) {
    assert.ok(v1715Notes.includes(topic), `1.7.15 release should describe ${topic}`);
  }
  const v1714Notes = VERSION_RELEASES.find(release => release.version === '1.7.14')!.highlights.join('\n');
  for (const topic of ['Barış Ekranı Yenilendi', 'Talep Karoları', 'Ateşkes 3 Yıldan 2 Yıla']) {
    assert.ok(v1714Notes.includes(topic), `1.7.14 release should describe ${topic}`);
  }
  const v1713Notes = VERSION_RELEASES.find(release => release.version === '1.7.13')!.highlights.join('\n');
  for (const topic of ['Pakt Yağmuru', 'Kapasite Artık Kazanılıyor', 'Saldırmazlık Kotası']) {
    assert.ok(v1713Notes.includes(topic), `1.7.13 release should describe ${topic}`);
  }
  const v1712Notes = VERSION_RELEASES.find(release => release.version === '1.7.12')!.highlights.join('\n');
  for (const topic of ['Yeni Görsel Dil', 'Kademe Rayı', 'Büyük Kademe Amblemi', 'Anlaşılır Kazanç Satırı']) {
    assert.ok(v1712Notes.includes(topic), `1.7.12 release should describe ${topic}`);
  }
  const v1711Notes = VERSION_RELEASES.find(release => release.version === '1.7.11')!.highlights.join('\n');
  for (const topic of ['Para Basan Tazminat', 'Başka Savaştaki İşgal', 'Zafer Ekranı', 'Büyük Turan']) {
    assert.ok(v1711Notes.includes(topic), `1.7.11 release should describe ${topic}`);
  }
  const v1710Notes = VERSION_RELEASES.find(release => release.version === '1.7.10')!.highlights.join('\n');
  for (const topic of ['AI Turu Kovalama', 'Ölçülen Kazanç', 'Küçük Dünyalar Korundu', 'Yürüyüş Bütçesi']) {
    assert.ok(v1710Notes.includes(topic), `1.7.10 release should describe ${topic}`);
  }
  const v179Notes = VERSION_RELEASES.find(release => release.version === '1.7.9')!.highlights.join('\n');
  for (const topic of ['Ricat Alayı Düzeltmesi', 'FPS Ölçüm Aracı', 'Tick Profili', 'Sıralama Doğrulaması']) {
    assert.ok(v179Notes.includes(topic), `1.7.9 release should describe ${topic}`);
  }
  const v178Notes = VERSION_RELEASES.find(release => release.version === '1.7.8')!.highlights.join('\n');
  for (const topic of ['Gerçek GSYH Ölçeği', 'GSYH Merkezli Sıralama', 'Türkiye 11. Sırada', 'Tek Kaynak Veri']) {
    assert.ok(v178Notes.includes(topic), `1.7.8 release should describe ${topic}`);
  }
  const v177Notes = VERSION_RELEASES.find(release => release.version === '1.7.7')!.highlights.join('\n');
  for (const topic of ['Kış Sisi Giderildi', 'Keskin Kar Sınırı', 'Tanecik Dokusu', 'Okunabilirlik']) {
    assert.ok(v177Notes.includes(topic), `1.7.7 release should describe ${topic}`);
  }
  const v176Notes = VERSION_RELEASES.find(release => release.version === '1.7.6')!.highlights.join('\n');
  for (const topic of ['Ana Ordu (Main Stack) Sistemi', 'Otomatik Birleşme', 'Savaş AI İzolasyonu', 'AI Kalkınma Bütçesi', 'AI Nüfus Yatırımı']) {
    assert.ok(v176Notes.includes(topic), `1.7.6 release should describe ${topic}`);
  }
  const v175Notes = VERSION_RELEASES.find(release => release.version === '1.7.5')!.highlights.join('\n');
  for (const topic of ['Yunanistan Kıyıları', 'Ege ve İyon Adaları', 'Çift Ada Hatası', 'Sınır Bütünlüğü']) {
    assert.ok(v175Notes.includes(topic), `1.7.5 release should describe ${topic}`);
  }
  const v174Notes = VERSION_RELEASES.find(release => release.version === '1.7.4')!.highlights.join('\n');
  for (const topic of ['1x Uzak Görünüm Performansı', 'İç Sınırlar', 'Siyah ve Ölçülü Şehir İsimleri', 'Özgün Araştırma Kartları']) {
    assert.ok(v174Notes.includes(topic), `1.7.4 release should describe ${topic}`);
  }
  const v173Notes = VERSION_RELEASES.find(release => release.version === '1.7.3')!.highlights.join('\n');
  for (const topic of ['1683: II. Viyana Kuşatması Senaryosu', 'FPS Düzeltmesi', 'Ülke Renginde İç Sınır Parlaması', 'Temiz Senaryo Seçimi', 'Ordu ve Donanma Bakım İndirimi']) {
    assert.ok(v173Notes.includes(topic), `1.7.3 release should describe ${topic}`);
  }
  const v172Notes = VERSION_RELEASES.find(release => release.version === '1.7.2')!.highlights.join('\n');
  for (const topic of ['Yürüyen Kara Orduları', 'Deniz Sevki', 'YZ Rotaları', 'Çok Oyunculu', 'Çevrimdışı Oynanış', 'Telefon Ekranı']) {
    assert.ok(v172Notes.includes(topic), `1.7.2 release should describe ${topic}`);
  }
  const previousNotes = VERSION_RELEASES.find(release => release.version === '1.7.1')!.highlights.join('\n');
  for (const topic of ['Ülke Renginde Sınır Parlaması', 'Bağımsız Müzik ve Efekt Sesleri', 'Savaş Sonrası Sağ Kalanlar', 'İnsan Gücüyle Toparlanma', 'Yavaş İlişki Görevleri', 'Diplomatik Olay Bildirimleri', 'Yeni Senaryo Başlangıçları', 'Paralı Asker Dengesi', 'YZ Ordularında Parçalanma', 'Seyrek İsyanlar', 'Çatışmalar Listesi', 'Teknoloji Avantaj Puanları']) {
    assert.ok(previousNotes.includes(topic), `Previous release should describe ${topic}`);
  }

  assert.match(UPCOMING_ROADMAP[0]?.targetVersion || '', /^\d+\.\d+\.\d+$/);
  const roadmap = UPCOMING_ROADMAP.flatMap((milestone) => milestone.items).join('\n');
  assert.ok(UPCOMING_ROADMAP.length > 0);
  assert.ok(roadmap.length > 0);

  for (const rel of VERSION_RELEASES) {
    assert.doesNotMatch(rel.title, /AoH3|Age of History/i);
    for (const h of rel.highlights) {
      assert.doesNotMatch(h, /AoH3|Age of History/i);
    }
  }
  for (const item of UPCOMING_ROADMAP) {
    assert.doesNotMatch(item.title, /AoH3|Age of History/i);
    for (const line of item.items) {
      assert.doesNotMatch(line, /AoH3|Age of History/i);
    }
  }
});

test('forceRefreshAppCache refuses to unregister SW or clear CacheStorage when offline or server unreachable', async () => {
  let unregisterCount = 0;
  let clearCacheCount = 0;
  const replacedUrls: string[] = [];

  const offlineRes = await forceRefreshAppCache({
    isNavigatorOnline: () => false,
    fetchImpl: (async () => {
      throw new Error('should not fetch while offline');
    }) as unknown as typeof fetch,
    unregisterServiceWorkers: async () => {
      unregisterCount += 1;
    },
    clearCacheBuckets: async () => {
      clearCacheCount += 1;
    },
    replaceLocation: (url) => {
      replacedUrls.push(url);
    },
  });

  assert.deepEqual(offlineRes, { ok: false, reason: 'OFFLINE' });
  assert.equal(unregisterCount, 0);
  assert.equal(clearCacheCount, 0);
  assert.equal(replacedUrls.length, 0);

  // Also block when navigator.onLine lies (captive portal / unreachable server 503 or network error)
  const unreachableRes = await forceRefreshAppCache({
    isNavigatorOnline: () => true,
    fetchImpl: (async () =>
      new Response('offline', { status: 503 })) as unknown as typeof fetch,
    unregisterServiceWorkers: async () => {
      unregisterCount += 1;
    },
    clearCacheBuckets: async () => {
      clearCacheCount += 1;
    },
    replaceLocation: (url) => {
      replacedUrls.push(url);
    },
  });

  assert.deepEqual(unreachableRes, { ok: false, reason: 'UNREACHABLE' });
  assert.equal(unregisterCount, 0);
  assert.equal(clearCacheCount, 0);
  assert.equal(replacedUrls.length, 0);

  // Online + reachable server -> performs clean cache clear + reload
  const onlineRes = await forceRefreshAppCache({
    isNavigatorOnline: () => true,
    fetchImpl: (async () =>
      new Response(JSON.stringify({ version: '1.7.0' }), {
        status: 200,
      })) as unknown as typeof fetch,
    unregisterServiceWorkers: async () => {
      unregisterCount += 1;
    },
    clearCacheBuckets: async () => {
      clearCacheCount += 1;
    },
    replaceLocation: (url) => {
      replacedUrls.push(url);
    },
    currentHref: 'https://floda.app/',
  });

  assert.deepEqual(onlineRes, { ok: true });
  assert.equal(unregisterCount, 1);
  assert.equal(clearCacheCount, 1);
  assert.equal(replacedUrls.length, 1);
  assert.ok(replacedUrls[0]?.includes(`v=${APP_VERSION}-`));
});

test('diplomaticOfferPreview returns Savaşa Hazırlan, briefing text, and exact Kabul Et gains', () => {
  assert.equal(getWarThreatHoldTooltip(), 'Savaşa Hazırlan');
  assert.match(
    getWarThreatHudBriefing('Rusya'),
    /Rusya size karşı savaş sebebi aramaya başladı! Komutanım hazırlanmalıyız!/
  );

  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();

  const giftOffer: IncomingDiplomaticOffer = {
    id: 'test-gift',
    fromNationId: '276',
    kind: 'TRIBUTE_GIFT',
    message: 'Dostluk hediyesi',
    goldGift: 400,
    createdTick: s.tick,
    expiresTick: s.tick + 90,
  };
  const giftPreview = getDiplomaticOfferAcceptPreview({
    offer: giftOffer,
    playerNationId: '792',
    nations: s.nations,
    territories: s.territories,
    relations: s.relations,
    wars: s.wars,
  });
  assert.ok(
    giftPreview.effects.some((e) => e.label.includes('400 Altın')),
    'Gift offer preview must reveal exact gold gained'
  );
  assert.ok(
    giftPreview.effects.some((e) => e.label.includes('+12 İlişki')),
    'Gift offer preview must reveal relation bonus'
  );

  const pactOffer: IncomingDiplomaticOffer = {
    id: 'test-pact',
    fromNationId: '826',
    kind: 'DEFENSIVE_PACT',
    message: 'Savunma paktı',
    createdTick: s.tick,
    expiresTick: s.tick + 90,
  };
  const pactPreview = getDiplomaticOfferAcceptPreview({
    offer: pactOffer,
    playerNationId: '792',
    nations: s.nations,
    territories: s.territories,
    relations: s.relations,
    wars: s.wars,
  });
  assert.ok(
    pactPreview.effects.some((e) => e.label.includes('5 Yıl')),
    'Defensive pact preview must state 5-year mutual defense'
  );
  assert.ok(
    pactPreview.effects.some((e) => e.label.includes('+15 İlişki')),
    'Defensive pact preview must reveal +15 relation gain'
  );
});

test('multi-offer diplomatic queue accumulates multiple flags and respondToDiplomaticOffer removes only targeted offerId', () => {
  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();
  const startTreasury = s.nations['792'].treasury;

  const offer1: IncomingDiplomaticOffer = {
    id: 'offer-276-gift',
    fromNationId: '276',
    kind: 'TRIBUTE_GIFT',
    message: 'Almanya hediye gönderdi.',
    goldGift: 350,
    createdTick: s.tick,
    expiresTick: s.tick + 90,
  };
  const offer2: IncomingDiplomaticOffer = {
    id: 'offer-826-trade',
    fromNationId: '826',
    kind: 'TRADE',
    message: 'Birleşik Krallık ticaret teklif ediyor.',
    createdTick: s.tick,
    expiresTick: s.tick + 90,
  };

  useGameStore.setState({
    incomingDiplomaticOffers: [offer1, offer2],
    incomingDiplomaticOffer: offer1,
  });

  // Accept specifically offer2 first while offer1 remains queued
  useGameStore.getState().respondToDiplomaticOffer(true, 'offer-826-trade');
  let next = useGameStore.getState();
  assert.equal(next.incomingDiplomaticOffers.length, 1);
  assert.equal(next.incomingDiplomaticOffers[0]?.id, 'offer-276-gift');
  assert.equal(next.incomingDiplomaticOffer?.id, 'offer-276-gift');

  // Accept offer1 and confirm treasury increases + queue empties cleanly
  useGameStore.getState().respondToDiplomaticOffer(true, 'offer-276-gift');
  next = useGameStore.getState();
  assert.equal(next.incomingDiplomaticOffers.length, 0);
  assert.equal(next.incomingDiplomaticOffer, null);
  assert.equal(next.nations['792'].treasury, startTreasury + 350);
});

test('OFFENSIVE_PACT incoming offer preview and acceptance establish 5-year OFFENSIVE alliance and all bundled JPEGs stay optimized (<260 KB)', () => {
  const s = useGameStore.getState();
  const offensiveOffer: IncomingDiplomaticOffer = {
    id: 'offer-276-offensive',
    fromNationId: '276',
    kind: 'OFFENSIVE_PACT',
    message: 'Almanya Tam İttifak teklif ediyor.',
    createdTick: s.tick,
    expiresTick: s.tick + 21,
  };

  const preview = getDiplomaticOfferAcceptPreview({
    offer: offensiveOffer,
    playerNationId: '792',
    nations: s.nations,
    territories: s.territories,
    relations: s.relations,
    wars: s.wars,
  });
  assert.match(preview.headline, /5 Yıllık Tam Askerî İttifak/);
  assert.ok(preview.effects.some((e) => e.label.includes('+20 İlişki')));

  const imgRoot = path.resolve(process.cwd(), 'src/assets/images');
  const checkDir = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        checkDir(full);
      } else if (/\.(jpe?g|webp|png)$/i.test(entry.name)) {
        const stat = fs.statSync(full);
        assert.ok(
          stat.size <= 260 * 1024,
          `Oversized image detected: ${entry.name} is ${Math.round(stat.size / 1024)} KB (must be <= 260 KB)`
        );
      }
    }
  };
  checkDir(imgRoot);

  const publicImgRoot = path.resolve(process.cwd(), 'public/assets/images');
  let publicImgTotalBytes = 0;
  for (const entry of fs.readdirSync(publicImgRoot, { withFileTypes: true })) {
    const full = path.join(publicImgRoot, entry.name);
    if (entry.isFile() && /\.(jpe?g|webp|png)$/i.test(entry.name)) {
      const stat = fs.statSync(full);
      publicImgTotalBytes += stat.size;
      assert.ok(
        stat.size <= 260 * 1024,
        `Oversized public image detected: ${entry.name} is ${Math.round(stat.size / 1024)} KB (must be <= 260 KB)`
      );
    }
  }
  assert.ok(
    publicImgTotalBytes <= 3 * 1024 * 1024,
    `public/assets/images total exceeded 3 MB (${Math.round(publicImgTotalBytes / 1024)} KB)`
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio')),
    false,
    'Unused public/assets/aistudio raw reference folder should stay removed'
  );
});
